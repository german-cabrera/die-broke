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
  it('compares the plan with and without the experience', () => {
    expect(lifeImpact(plan(), 'trip')).toEqual({
      withoutCents: [100_000_00, 100_000_00, 70_000_00, 40_000_00],
      paidCents: 5_000_00,
      endingCents: 5_000_00,
      retireCents: 5_000_00,
      // A quarter of a year's take-home pay.
      weeksOfWork: 13,
    })
  })

  it('counts a yearly experience every year, and the growth it gives up', () => {
    const impact = lifeImpact(
      plan({
        accounts: [{ id: 'cash', type: 'cash', balanceCents: 100_000_00, expectedReturn: 0.1 }],
        experiences: [{ id: 'trip', yearlyCents: 1_000_00, startAge: 40, endAge: 41 }],
      }),
      'trip',
    )
    expect(impact?.paidCents).toBe(2_000_00)
    expect(impact?.endingCents).toBeGreaterThan(2_000_00)
  })

  it("shows balances in each year's own dollars", () => {
    const inflated = lifeImpact(plan({ inflationRate: 0.1 }), 'trip')
    const flat = lifeImpact(plan(), 'trip')
    expect(inflated?.endingCents).toBeGreaterThan(flat?.endingCents ?? 0)
    expect(inflated?.paidCents).toBe(5_000_00)
  })

  it('leaves out what does not apply', () => {
    const retired = lifeImpact(plan({ retirementAge: 40, incomes: [] }), 'trip')
    expect(retired?.retireCents).toBeNull()
    expect(retired?.weeksOfWork).toBeNull()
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
