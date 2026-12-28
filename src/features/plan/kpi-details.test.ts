import { describe, expect, it } from 'vitest'

import {
  inFutureDollars,
  retirementNeed,
  runProjection,
  spendableInRetirement,
  type Plan,
} from '@/engine'

import { kpiDetails } from './kpi-details'

// $100,000 of cash, a $20,000 salary that all goes on living until retiring
// at 42, then two retired years on $30,000 each. At 10% inflation, cash
// earning 10% and a salary that keeps up stay flat in today's dollars.
function detailsFor(overrides: Partial<Plan> = {}) {
  const plan: Plan = {
    startAge: 40,
    endAge: 43,
    retirementAge: 42,
    retirementSpendingCents: 30_000_00,
    floorCents: 0,
    targetEndingCents: 0,
    taxRate: 0,
    inflationRate: 0.1,
    accounts: [{ id: 'cash', type: 'cash', balanceCents: 100_000_00, expectedReturn: 0.1 }],
    contributions: [],
    incomes: [{ id: 'pay', yearlyCents: 20_000_00, startAge: 40, endAge: 41, raiseRate: null }],
    spending: [],
    experiences: [],
    ...overrides,
  }
  const projection = runProjection(plan)
  return kpiDetails({
    plan,
    projection,
    shown: inFutureDollars(projection, plan),
    need: retirementNeed(plan),
    couldSpendCents: spendableInRetirement(plan),
    thisYear: 2026,
  })
}

const rows = (details: ReturnType<typeof detailsFor>, key: string) =>
  details[key].rows.map(({ label, value }) => [label, value])

describe('kpiDetails', () => {
  it("shows what you could spend in today's dollars and in the dollars of each year", () => {
    // $100,000 over two retired years: $50,000 a year, $4,166.67 a month.
    // Prices rise 21% by 42 and 33.1% by 43.
    expect(rows(detailsFor(), 'couldSpend')).toEqual([
      ["In today's dollars", '$4,167/mo'],
      ['In 2028, when you retire', '$5,042/mo'],
      ['In 2029, at 43', '$5,546/mo'],
      ['You plan, today', '$2,500/mo'],
      ['Room to spend more', '$1,667/mo'],
    ])
  })

  it('shows your number both ways, and what it pays for', () => {
    expect(rows(detailsFor(), 'need')).toEqual([
      ['In 2028 dollars', '$72.6K'],
      ["In today's dollars", '$60K'],
      ['Pays for, today', '$2,500/mo'],
      ['The same, in 2028', '$3,025/mo'],
      ['For', '2 years, to 43'],
      ['Leaves at the end', '$0'],
    ])
  })

  it("shows how today's balance grows into what you are on pace for", () => {
    // Nothing saved; the 10% cash earns is all growth in the dollars of each year.
    expect(rows(detailsFor(), 'onPace')).toEqual([
      ['Today', '$100K'],
      ['Growth', '+$21K'],
      ['In 2028 dollars', '$121K'],
      ["In today's dollars", '$100K'],
      ['More than you need', '$48.4K'],
    ])
  })

  it('shows the lowest balance once retired, or when the money runs out', () => {
    // $40,000 left at 43, at the start of age 44: four years of 10%.
    expect(rows(detailsFor(), 'runsOut')).toEqual([
      ['Lowest once retired', '$58.6K at 43'],
      ["In today's dollars", '$40K'],
    ])
    expect(rows(detailsFor({ retirementSpendingCents: 80_000_00 }), 'runsOut')).toEqual([
      ['Runs out', 'At 43, in 2029'],
      ['Years without money', '1'],
      ['Could spend instead, today', '$4,167/mo'],
    ])
  })

  it('counts what is left at the end as money you could have spent', () => {
    const details = detailsFor({ retirementSpendingCents: 20_000_00 })

    expect(rows(details, 'ending')).toEqual([
      ['At the end of 2029', '$87.8K'],
      ["In today's dollars", '$60K'],
      ['Your target', '$0'],
      ['Could spend instead', '+$2,500/mo retired'],
    ])
    expect(details.ending.note).toContain('never got to use')
  })

  it('splits what you have today by how it is taxed', () => {
    const details = detailsFor({
      taxRate: 0.2,
      accounts: [
        { id: 'cash', type: 'cash', balanceCents: 20_000_00, expectedReturn: 0.1 },
        { id: '401k', type: '401k', balanceCents: 100_000_00, expectedReturn: 0.1 },
      ],
    })

    expect(rows(details, 'today')).toEqual([
      ['Cash & brokerage', '$20K'],
      ['Pre-tax (401k)', '$100K'],
      ['After tax, about', '$100K'],
    ])
  })
})
