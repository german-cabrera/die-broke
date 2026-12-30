import { describe, expect, it } from 'vitest'

import { earliestRetirementAge } from './earliest'
import { runProjection } from './projection'
import { account, amount, cash, fixed, income, makePlan, percentOf } from './test/plan'

describe('earliestRetirementAge', () => {
  // $10,000 in cash and no growth, ages 30 to 33. Earning $20,000 a year
  // and saving $10,000 of it until retiring: retiring at a, you start
  // retirement with $10,000 + $10,000 × (a − 30) and need $10,000 for each
  // of the 34 − a years left.
  const savings = cash(1_000_000)
  const plan = makePlan({
    endAge: 33,
    retirementAge: 33,
    accounts: [savings],
    incomes: [income(2_000_000, 30)],
    contributions: [fixed(savings, 1_000_000, 30, null)],
  })

  it('is the first age where what you have covers the years left', () => {
    // At 31: $20,000 for three years of $10,000. At 32: $30,000 for two.
    expect(earliestRetirementAge(plan, 1_000_000)).toBe(32)
  })

  it('can be now', () => {
    // $10,000 covers four years of $2,500.
    expect(earliestRetirementAge(plan, 250_000)).toBe(30)
  })

  it('keeps the cushion', () => {
    // Retiring at 32 would end at $10,000, at 33 with $30,000 left.
    expect(earliestRetirementAge({ ...plan, floorCents: 1_500_000 }, 1_000_000)).toBe(33)
  })

  it('is null when no age is enough', () => {
    expect(earliestRetirementAge(plan, 5_000_000)).toBeNull()
  })

  it("doesn't depend on the retirement age or spending in the plan", () => {
    const other = { ...plan, retirementAge: 30, retirementSpendingCents: 9_999_900 }

    expect(earliestRetirementAge(other, 1_000_000)).toBe(32)
  })

  it('is the exact boundary of being on track', () => {
    const k401 = account('401k', 5_000_000, 0.07)
    const pay = income(9_000_000, 30, null, 0.01)
    const growing = makePlan({
      endAge: 90,
      retirementAge: 65,
      taxRate: 0.22,
      inflationRate: 0.03,
      floorCents: 2_500_000,
      accounts: [k401, cash(1_000_000, 0.02)],
      incomes: [pay, income(2_400_000, 67, 90)],
      contributions: [percentOf(pay, k401, 0.1, 0.04)],
      experiences: [amount(800_000, 40, 49)],
    })
    const spending = 4_500_000
    const age = earliestRetirementAge(growing, spending)
    if (age === null) throw new Error('expected an age')
    const onTrack = (retirementAge: number) =>
      runProjection({ ...growing, retirementAge, retirementSpendingCents: spending }).summary
        .onTrack

    expect(age).toBeGreaterThan(30)
    expect(onTrack(age)).toBe(true)
    expect(onTrack(age - 1)).toBe(false)
  })
})
