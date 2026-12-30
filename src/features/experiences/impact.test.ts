import { describe, expect, it } from 'vitest'

import type { Plan } from '@/engine'

import { lifeImpact, workText } from './impact'

// $100,000 of cash earning nothing, a $20,000 salary that all goes on living
// until retiring at 42, then two retired years on $30,000 each, and a
// $5,000 trip at 41.
function plan(overrides: Partial<Plan> = {}): Plan {
  return {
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
    experiences: [{ id: 'trip', yearlyCents: 5_000_00, startAge: 41, endAge: 41 }],
    ...overrides,
  }
}

describe('lifeImpact', () => {
  it('measures one before retirement by what you retire with', () => {
    expect(lifeImpact(plan(), 'trip')).toEqual({
      withoutCents: [100_000_00, 100_000_00, 70_000_00, 40_000_00],
      paidCents: 5_000_00,
      retireCents: 5_000_00,
      timesPrice: 1,
      numberCents: null,
      // A quarter of a year's take-home pay.
      weeksOfWork: 13,
    })
  })

  it('measures one once retired by how much more you need', () => {
    const impact = lifeImpact(
      plan({ experiences: [{ id: 'trip', yearlyCents: 5_000_00, startAge: 43, endAge: 43 }] }),
      'trip',
    )
    expect(impact).toMatchObject({ retireCents: null, timesPrice: null, numberCents: 5_000_00 })
  })

  it('measures one that spans retirement both ways', () => {
    const impact = lifeImpact(
      plan({ experiences: [{ id: 'trip', yearlyCents: 5_000_00, startAge: 41, endAge: 42 }] }),
      'trip',
    )
    expect(impact).toMatchObject({
      paidCents: 10_000_00,
      retireCents: 5_000_00,
      numberCents: 5_000_00,
    })
  })

  it('counts the growth the money gives up by retirement', () => {
    const impact = lifeImpact(
      plan({
        accounts: [{ id: 'cash', type: 'cash', balanceCents: 100_000_00, expectedReturn: 0.1 }],
        experiences: [{ id: 'trip', yearlyCents: 1_000_00, startAge: 40, endAge: 41 }],
      }),
      'trip',
    )
    expect(impact?.paidCents).toBe(2_000_00)
    expect(impact?.retireCents).toBeGreaterThan(2_000_00)
    expect(impact?.timesPrice).toBeGreaterThan(1)
  })

  it("shows what you retire with in that year's dollars", () => {
    // A 10% return before 10% inflation earns nothing after it.
    const impact = lifeImpact(
      plan({
        inflationRate: 0.1,
        accounts: [{ id: 'cash', type: 'cash', balanceCents: 100_000_00, expectedReturn: 0.1 }],
      }),
      'trip',
    )
    expect(impact?.retireCents).toBeCloseTo(6_050_00, -1)
    expect(impact?.timesPrice).toBeCloseTo(1)
    expect(impact?.paidCents).toBe(5_000_00)
  })

  it('leaves out work and what you retire with once you are retired', () => {
    const retired = lifeImpact(plan({ retirementAge: 40, incomes: [] }), 'trip')
    expect(retired).toMatchObject({ retireCents: null, numberCents: 5_000_00, weeksOfWork: null })
  })

  it('is null for an experience the plan does not count', () => {
    expect(lifeImpact(plan(), 'someday')).toBeNull()
  })
})

describe('workText', () => {
  it('picks a unit that reads well', () => {
    expect(workText(0.2)).toBe('About 1 day')
    expect(workText(0.6)).toBe('About 3 days')
    expect(workText(1)).toBe('About 1 week')
    expect(workText(8.4)).toBe('About 8 weeks')
    expect(workText(13)).toBe('About 3 months')
    expect(workText(130)).toBe('About 2.5 years')
  })
})
