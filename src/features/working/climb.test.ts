import { describe, expect, it } from 'vitest'

import { inFutureDollars, runProjection, type Plan, type YearRow } from '@/engine'

import { climbRange, growthPassesSaving, inTrouble, milestones, moneySources } from './climb'

const row = (overrides: Partial<YearRow>): YearRow => ({
  age: 40,
  startCents: 0,
  incomeCents: 0,
  preTaxContributionsCents: 0,
  postTaxContributionsCents: 0,
  employerContributionsCents: 0,
  taxesCents: 0,
  incomeTaxCents: 0,
  livingCents: 0,
  spendingCents: 0,
  experiencesCents: 0,
  extraSpendingCents: 0,
  leftoverCents: 0,
  withdrawalsCents: 0,
  growthCents: 0,
  endCents: 0,
  accountEndCents: {},
  endByTaxCents: { preTax: 0, roth: 0, taxable: 0 },
  ...overrides,
})

/** Rows with only an age and a year-end balance, starting from today's. */
const balances = (todayCents: number, ends: number[]) =>
  ends.map((endCents, i) =>
    row({ age: 30 + i, startCents: i === 0 ? todayCents : ends[i - 1], endCents }),
  )

describe('moneySources', () => {
  it("splits a balance into today's, what you saved with the match, and growth", () => {
    const sources = moneySources([
      row({
        age: 30,
        startCents: 100_000_00,
        preTaxContributionsCents: 8_000_00,
        postTaxContributionsCents: 2_000_00,
        employerContributionsCents: 4_000_00,
        growthCents: 7_000_00,
        endCents: 121_000_00,
      }),
      row({
        age: 31,
        startCents: 121_000_00,
        preTaxContributionsCents: 14_000_00,
        growthCents: 12_000_00,
        endCents: 147_000_00,
      }),
    ])

    expect(sources).toEqual([
      { had: 100_000_00, saved: 14_000_00, growth: 7_000_00, short: 0 },
      { had: 100_000_00, saved: 28_000_00, growth: 19_000_00, short: 0 },
    ])
  })

  it('counts income you did not spend as saved', () => {
    const [year] = moneySources([
      row({ startCents: 50_000_00, leftoverCents: 6_000_00, endCents: 56_000_00 }),
    ])

    expect(year).toEqual({ had: 50_000_00, saved: 6_000_00, growth: 0, short: 0 })
  })

  it('takes withdrawals out of each part in proportion', () => {
    const sources = moneySources([
      row({
        age: 30,
        startCents: 100_000_00,
        postTaxContributionsCents: 50_000_00,
        growthCents: 50_000_00,
        endCents: 200_000_00,
      }),
      // A fifth of the balance comes out: a fifth of each part.
      row({ age: 31, startCents: 200_000_00, withdrawalsCents: 40_000_00, endCents: 160_000_00 }),
    ])

    expect(sources[1]).toEqual({ had: 80_000_00, saved: 40_000_00, growth: 40_000_00, short: 0 })
  })

  it('shows a balance below zero as short, and money that comes in after it as saved', () => {
    const sources = moneySources([
      row({ age: 30, startCents: 10_000_00, withdrawalsCents: 15_000_00, endCents: -5_000_00 }),
      row({ age: 31, startCents: -5_000_00, leftoverCents: 12_000_00, endCents: 7_000_00 }),
    ])

    expect(sources).toEqual([
      { had: 0, saved: 0, growth: 0, short: -5_000_00 },
      { had: 0, saved: 7_000_00, growth: 0, short: 0 },
    ])
  })

  it("always adds up to the balance, in each year's own dollars", () => {
    // Saving into a 401k with a match, then retiring onto it.
    const plan: Plan = {
      startAge: 30,
      endAge: 50,
      retirementAge: 40,
      retirementSpendingCents: 40_000_00,
      floorCents: 0,
      targetEndingCents: 0,
      taxRate: 0.2,
      inflationRate: 0.03,
      accounts: [{ id: '401k', type: '401k', balanceCents: 50_000_00, expectedReturn: 0.08 }],
      contributions: [
        {
          id: 'c',
          accountId: '401k',
          kind: 'percentOfIncome',
          incomeId: 'pay',
          percent: 0.1,
          employerPercent: 0.05,
        },
      ],
      incomes: [{ id: 'pay', yearlyCents: 100_000_00, startAge: 30, endAge: 39, raiseRate: null }],
      spending: [],
      experiences: [],
    }
    const { rows } = inFutureDollars(runProjection(plan), plan)

    moneySources(rows).forEach((parts, i) => {
      expect(parts.had + parts.saved + parts.growth + parts.short).toBe(rows[i].endCents)
    })
  })
})

describe('milestones', () => {
  it('finds the years you reach a quarter, half and three-quarters of your number', () => {
    const rows = balances(100_00, [200_00, 300_00, 600_00, 800_00, 1_000_00])

    expect(milestones(rows, { age: 34, cents: 1_000_00 })).toEqual([
      { share: 0.25, age: 31 },
      { share: 0.5, age: 32 },
      { share: 0.75, age: 33 },
    ])
  })

  it("leaves out ones you've passed, and ones you won't reach before you retire", () => {
    const rows = balances(300_00, [400_00, 500_00, 600_00, 1_000_00])

    expect(milestones(rows, { age: 33, cents: 1_000_00 })).toEqual([{ share: 0.5, age: 31 }])
  })

  it('has none when you need nothing', () => {
    expect(milestones(balances(0, [100_00]), { age: 31, cents: 0 })).toEqual([])
  })
})

describe('growthPassesSaving', () => {
  const year = (age: number, saved: number, growth: number) =>
    row({ age, preTaxContributionsCents: saved, growthCents: growth })

  it('finds the first working year growth is more than you save', () => {
    const rows = [year(30, 10_000, 4_000), year(31, 10_000, 9_000), year(32, 10_000, 11_000)]

    expect(growthPassesSaving(rows, 40)).toBe(32)
  })

  it("is null when growth is already more, it won't be before you retire, or you save nothing", () => {
    expect(growthPassesSaving([year(30, 10_000, 12_000)], 40)).toBeNull()
    expect(growthPassesSaving([year(30, 10_000, 4_000), year(31, 0, 50_000)], 31)).toBeNull()
    expect(growthPassesSaving([year(30, 0, 1_000), year(31, 0, 2_000)], 40)).toBeNull()
  })
})

describe('climbRange', () => {
  it('runs from today until three years into retirement', () => {
    expect(climbRange({ startAge: 26, retirementAge: 40, endAge: 90 })).toEqual({
      fromAge: 26,
      toAge: 42,
    })
  })

  it('stops at the end of the plan', () => {
    expect(climbRange({ startAge: 26, retirementAge: 89, endAge: 90 })).toEqual({
      fromAge: 26,
      toAge: 90,
    })
  })

  it('has no climb once retired, when retiring within three years, or after the plan ends', () => {
    expect(climbRange({ startAge: 70, retirementAge: 65, endAge: 90 })).toBeNull()
    expect(climbRange({ startAge: 63, retirementAge: 65, endAge: 90 })).toBeNull()
    expect(climbRange({ startAge: 30, retirementAge: 95, endAge: 90 })).toBeNull()
  })
})

describe('inTrouble', () => {
  const summary = { peak: { age: 40, balanceCents: 0 }, endingCents: 0, onTrack: true }

  it('is true when money runs out or drops below the cushion', () => {
    expect(inTrouble({ ...summary, depletionAge: 80, floorBreachAge: 78 })).toBe(true)
    expect(inTrouble({ ...summary, depletionAge: null, floorBreachAge: 78 })).toBe(true)
    expect(inTrouble({ ...summary, depletionAge: null, floorBreachAge: null })).toBe(false)
  })
})
