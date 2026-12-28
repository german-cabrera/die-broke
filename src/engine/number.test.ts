import { describe, expect, it } from 'vitest'

import { retirementNeed } from './number'
import { runProjection } from './projection'
import { account, cash, income, makePlan } from './test/plan'

// Working at 30 with nothing coming in, retired at 31 and 32, spending
// $10,000 a year: two retired years.
const twoRetiredYears = (overrides: Parameters<typeof makePlan>[0] = {}) =>
  makePlan({
    retirementAge: 31,
    retirementSpendingCents: 1_000_000,
    accounts: [cash(5_000_000)],
    ...overrides,
  })

describe('retirementNeed', () => {
  it('is what the retired years spend, with nothing earned', () => {
    expect(retirementNeed(twoRetiredYears())).toEqual({
      age: 31,
      cents: 2_000_000,
      onPaceCents: 5_000_000,
      path: [
        { age: 30, cents: 2_000_000 },
        { age: 31, cents: 1_000_000 },
        { age: 32, cents: 0 },
      ],
    })
  })

  it('keeps the cushion in every retired year and the target at the end', () => {
    expect(retirementNeed(twoRetiredYears({ floorCents: 500_000 })).cents).toBe(2_500_000)
    expect(retirementNeed(twoRetiredYears({ targetEndingCents: 300_000 })).cents).toBe(2_300_000)
  })

  it('counts growth, to the cent', () => {
    // At 10%, growth is earned on the start plus half the year's withdrawal:
    // end31 = N - 10,000 + (N - 5,000) x 0.1, end32 = end31 - 10,000 +
    // (end31 - 5,000) x 0.1 >= 0, so N >= $18,223.14. Rounding each year's
    // growth to the cent makes $18,223.14 the smallest that ends at 0 or more.
    const plan = twoRetiredYears({ accounts: [cash(5_000_000, 0.1)] })
    const need = retirementNeed(plan)

    expect(need.cents).toBe(1_822_314)
    expect(need.path.at(-1)).toEqual({ age: 32, cents: 0 })
  })

  it('counts the tax on 401k withdrawals', () => {
    // Netting $10,000 at a 20% rate takes $12,500 out of a 401k each year.
    const plan = twoRetiredYears({ taxRate: 0.2, accounts: [account('401k', 5_000_000)] })

    expect(retirementNeed(plan).cents).toBe(2_500_000)
  })

  it('is zero when income in retirement covers the spending', () => {
    const plan = twoRetiredYears({ incomes: [income(1_000_000, 31, 32)] })

    expect(retirementNeed(plan).cents).toBe(0)
  })

  it('works with no accounts at all', () => {
    expect(retirementNeed(twoRetiredYears({ accounts: [] }))).toMatchObject({
      cents: 2_000_000,
      onPaceCents: 0,
    })
  })

  it('is what you need now once you are retired', () => {
    const plan = makePlan({ retirementSpendingCents: 1_000_000, accounts: [cash(5_000_000)] })

    expect(retirementNeed(plan)).toEqual({
      age: 30,
      cents: 3_000_000,
      onPaceCents: 5_000_000,
      path: [
        { age: 30, cents: 2_000_000 },
        { age: 31, cents: 1_000_000 },
        { age: 32, cents: 0 },
      ],
    })
  })
})

describe('balanceAtRetirementCents', () => {
  it('sets the total at retirement, keeping each account share', () => {
    const plan = makePlan({
      endAge: 31,
      retirementAge: 31,
      accounts: [cash(3_000_000), account('taxable', 1_000_000)],
    })
    const row = runProjection(plan, { balanceAtRetirementCents: 8_000_000 }).rows[1]

    expect(row.startCents).toBe(8_000_000)
    expect(Object.values(row.accountEndCents)).toEqual([6_000_000, 2_000_000])
  })

  it('puts it all in the leftover account when nothing is there to share', () => {
    const plan = makePlan({ endAge: 31, retirementAge: 31, accounts: [account('roth', 0)] })
    const row = runProjection(plan, { balanceAtRetirementCents: 500_000 }).rows[1]

    expect(row.endByTaxCents).toEqual({ preTax: 0, roth: 0, taxable: 500_000 })
  })
})
