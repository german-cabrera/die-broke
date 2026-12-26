import { describe, expect, it } from 'vitest'

import {
  inFutureDollars,
  retirementNeed,
  runProjection,
  spendableInRetirement,
  type Plan,
} from '@/engine'

import { retirementKpis } from './working-kpis'

// $100,000 of cash earning nothing, a $20,000 salary that all goes on living
// until retiring at 42, then two retired years on $30,000 each.
function kpisFor(overrides: Partial<Plan> = {}) {
  const plan: Plan = {
    startAge: 40,
    endAge: 43,
    retirementAge: 42,
    retirementSpendingCents: 30_000_00,
    floorCents: 0,
    targetEndingCents: 0,
    taxRate: 0,
    inflationRate: 0,
    accounts: [{ id: 'cash', type: 'cash', balanceCents: 100_000_00, expectedReturn: 0 }],
    contributions: [],
    incomes: [{ id: 'pay', yearlyCents: 20_000_00, startAge: 40, endAge: 41, raiseRate: null }],
    spending: [],
    experiences: [],
    ...overrides,
  }
  const projection = runProjection(plan)
  return retirementKpis({
    plan,
    projection,
    shown: inFutureDollars(projection, plan),
    todayCents: projection.rows[0].startCents,
    need: retirementNeed(plan),
    couldSpendCents: spendableInRetirement(plan),
    thisYear: 2026,
  })
}

const byKey = (kpis: ReturnType<typeof kpisFor>, key: string) => kpis.find((k) => k.key === key)

describe('retirementKpis', () => {
  it('compares what retiring needs with what you are on pace for', () => {
    const kpis = kpisFor()

    expect(kpis.map((k) => k.key)).toEqual([
      'today',
      'need',
      'onPace',
      'couldSpend',
      'runsOut',
      'ending',
    ])
    // Two retired years at $30,000 need $60,000; you'll have $100,000.
    expect(byKey(kpis, 'need')).toMatchObject({
      amount: 60_000_00,
      detail: 'In 2028, when you retire',
    })
    expect(byKey(kpis, 'onPace')).toMatchObject({
      amount: 100_000_00,
      warning: false,
      detail: '$40K more than you need',
    })
  })

  it('shows what you could spend a month once retired, next to the plan', () => {
    // $100,000 over two years is $50,000 a year: $4,166.66 a month.
    expect(byKey(kpisFor(), 'couldSpend')).toMatchObject({
      amount: 4_166_66,
      per: 'month',
      detail: "Today's $ · plan $2,500",
    })
  })

  it("shows balances in the dollars of their year, and spending in today's", () => {
    // At 10% inflation, cash earning 10% and a salary that keeps up stay
    // flat in today's dollars. Two years on, $1 then buys what $1 / 1.21 does now.
    const kpis = kpisFor({
      inflationRate: 0.1,
      accounts: [{ id: 'cash', type: 'cash', balanceCents: 100_000_00, expectedReturn: 0.1 }],
    })

    expect(byKey(kpis, 'today')?.amount).toBe(100_000_00)
    expect(byKey(kpis, 'need')?.amount).toBe(72_600_00)
    expect(byKey(kpis, 'onPace')).toMatchObject({
      amount: 121_000_00,
      detail: '$48.4K more than you need',
    })
    expect(byKey(kpis, 'couldSpend')?.amount).toBe(4_166_66)
    // $40,000 left over at 43, at the start of age 44: 4 years of 10%.
    expect(byKey(kpis, 'ending')?.amount).toBe(58_564_00)
  })

  it('warns when you are short', () => {
    expect(byKey(kpisFor({ retirementSpendingCents: 80_000_00 }), 'onPace')).toMatchObject({
      warning: true,
      detail: '$60K short',
    })
  })

  it('warns when no retirement spending works', () => {
    // Below a $200,000 cushion while still working.
    expect(byKey(kpisFor({ floorCents: 200_000_00 }), 'couldSpend')).toMatchObject({
      amount: null,
      text: '–',
      warning: true,
    })
  })

  it('leaves retirement out of a plan that ends first', () => {
    expect(kpisFor({ retirementAge: 60 }).map((k) => k.key)).toEqual(['today', 'runsOut', 'ending'])
  })

  it('says what you have and need now once you are retired', () => {
    const kpis = kpisFor({ retirementAge: 40 })

    expect(byKey(kpis, 'need')?.detail).toBe('What you need now')
    expect(byKey(kpis, 'onPace')).toMatchObject({ label: 'You have', amount: 100_000_00 })
  })
})
