import { describe, expect, it } from 'vitest'

import { runProjection } from './projection'
import { spendableEveryYear, spendableThisYear } from './spendable'
import { amount, cash, income, makePlan } from './test/plan'

describe('spendableEveryYear', () => {
  it('spreads spare money evenly over the years', () => {
    // $30,000, no growth, three years: $10,000 a year.
    expect(spendableEveryYear(makePlan({ accounts: [cash(3_000_000)] }))).toBe(1_000_000)
  })

  it('keeps the target for the end', () => {
    const plan = makePlan({ targetEndingCents: 600_000, accounts: [cash(3_000_000)] })

    expect(spendableEveryYear(plan)).toBe(800_000)
  })

  it('stays above the floor in every year, not just at the end', () => {
    // $10,000 now and $30,000 of income at 32, with a $5,000 floor. The total
    // would allow far more, but the floor at 31 limits it: 1M - 2x >= 0.5M.
    const plan = makePlan({
      floorCents: 500_000,
      accounts: [cash(1_000_000)],
      incomes: [income(3_000_000, 32, 32)],
    })

    expect(spendableEveryYear(plan)).toBe(250_000)
  })

  it('is negative when the plan is short', () => {
    // Nothing saved and $10,000 a year of spending: you'd need $10,000 more a year.
    const plan = makePlan({ endAge: 31, spending: [amount(1_000_000, 30, 31)] })

    expect(spendableEveryYear(plan)).toBe(-1_000_000)
  })

  it('is the exact boundary of being on track, to the cent', () => {
    const plan = makePlan({
      endAge: 90,
      taxRate: 0.22,
      floorCents: 2_000_000,
      targetEndingCents: 0,
      accounts: [
        cash(15_000_000, 0.05),
        { ...cash(40_000_000), type: '401k', expectedReturn: 0.06 },
      ],
      incomes: [income(12_000_000, 30, 55), income(3_000_000, 67, 90)],
      spending: [amount(5_000_000, 30, 90)],
      experiences: [amount(1_200_000, 35), amount(500_000, 40, 60)],
    })
    const extra = spendableEveryYear(plan)
    if (extra === null) throw new Error('expected an amount')

    expect(runProjection(plan, { extraEveryYearCents: extra }).summary.onTrack).toBe(true)
    expect(runProjection(plan, { extraEveryYearCents: extra + 1 }).summary.onTrack).toBe(false)
  })
})

describe('spendableThisYear', () => {
  it('can use all the spare money at once', () => {
    expect(spendableThisYear(makePlan({ accounts: [cash(3_000_000)] }))).toBe(3_000_000)
  })

  it('is the exact boundary of being on track, to the cent', () => {
    const plan = makePlan({
      endAge: 70,
      floorCents: 1_000_000,
      accounts: [cash(20_000_000, 0.04)],
      incomes: [income(6_000_000, 30, 60)],
      spending: [amount(4_000_000, 30, 70)],
    })
    const extra = spendableThisYear(plan)
    if (extra === null) throw new Error('expected an amount')

    expect(runProjection(plan, { extraFirstYearCents: extra }).summary.onTrack).toBe(true)
    expect(runProjection(plan, { extraFirstYearCents: extra + 1 }).summary.onTrack).toBe(false)
  })
})
