import { describe, expect, it } from 'vitest'

import { inFutureDollars, inflationFactor, toFutureCents } from './dollars'
import { runProjection } from './projection'
import { account, amount, cash, fixed, income, makePlan } from './test/plan'

describe('inflationFactor and toFutureCents', () => {
  it('grow by inflation each year from now', () => {
    const plan = makePlan({ startAge: 30, inflationRate: 0.03 })

    expect(inflationFactor(30, plan)).toBe(1)
    expect(inflationFactor(32, plan)).toBeCloseTo(1.0609, 12)
    // $100,000 of today's money is written $106,090 in two years.
    expect(toFutureCents(10_000_000, 32, plan)).toBe(10_609_000)
  })
})

describe('inFutureDollars', () => {
  it('shows a balance that keeps up with inflation rising, with the peak at the end', () => {
    // 3% before 3% inflation is 0% after it: flat in today's dollars. Each
    // End is a year further on, so $100,000 reads $103,000 at the end of
    // this year, then $106,090 and $109,272.70.
    const plan = makePlan({
      inflationRate: 0.03,
      accounts: [account('taxable', 10_000_000, 0.03)],
    })
    const projection = runProjection(plan)
    const future = inFutureDollars(projection, plan)

    expect(projection.rows.map((row) => row.endCents)).toEqual([10_000_000, 10_000_000, 10_000_000])
    expect(future.rows.map((row) => [row.startCents, row.growthCents, row.endCents])).toEqual([
      [10_000_000, 300_000, 10_300_000],
      [10_300_000, 309_000, 10_609_000],
      [10_609_000, 318_270, 10_927_270],
    ])
    expect(projection.summary.peak).toEqual({ age: 30, balanceCents: 10_000_000 })
    expect(future.summary.peak).toEqual({ age: 32, balanceCents: 10_927_270 })
    expect(future.summary.endingCents).toBe(10_927_270)
  })

  it('shows cash earning 0% as the same amount every year', () => {
    // In today's dollars it shrinks; on paper it doesn't change.
    const plan = makePlan({ inflationRate: 0.03, accounts: [cash(2_000_000, 0)] })
    const future = inFutureDollars(runProjection(plan), plan)

    expect(future.rows.map((row) => [row.endCents, row.growthCents])).toEqual([
      [2_000_000, 0],
      [2_000_000, 0],
      [2_000_000, 0],
    ])
  })

  it("keeps every row adding up, each Start at the year before's End", () => {
    // Uneven amounts, so rounding has something to do.
    const brokerage = account('taxable', 12_345_678, 0.071)
    const k401 = account('401k', 5_432_109, 0.093)
    const plan = makePlan({
      endAge: 40,
      retirementAge: 36,
      taxRate: 0.237,
      inflationRate: 0.031,
      accounts: [brokerage, k401, cash(98_765)],
      incomes: [income(9_123_457, 30, null, 0.045)],
      contributions: [fixed(brokerage, 777_777, 30, null)],
      spending: [amount(1_234_567, 33, 38)],
      experiences: [amount(654_321, 37)],
    })
    const projection = runProjection(plan)
    const future = inFutureDollars(projection, plan)

    // This year's Start and flows are today's; its End is a year on.
    expect(future.rows[0]).toMatchObject({
      startCents: projection.rows[0].startCents,
      incomeCents: projection.rows[0].incomeCents,
      livingCents: projection.rows[0].livingCents,
    })
    future.rows.forEach((row, i) => {
      if (i > 0) expect(row.startCents).toBe(future.rows[i - 1].endCents)
      const { preTax, roth, taxable } = row.endByTaxCents
      expect(row.endCents).toBe(preTax + roth + taxable)
      expect(row.endCents).toBe(
        row.startCents +
          row.growthCents +
          row.incomeCents +
          row.employerContributionsCents -
          row.taxesCents -
          row.livingCents -
          row.spendingCents -
          row.experiencesCents -
          row.extraSpendingCents,
      )
    })
    // Flows grow by the year's factor and End by the next year's.
    projection.rows.forEach((today, i) => {
      const during = inflationFactor(today.age, plan)
      const after = inflationFactor(today.age + 1, plan)
      expect(Math.abs(future.rows[i].livingCents - today.livingCents * during)).toBeLessThanOrEqual(
        0.5,
      )
      expect(Math.abs(future.rows[i].endCents - today.endCents * after)).toBeLessThanOrEqual(1.5)
    })
  })

  it("keeps when the money runs out, and today's balances, as they are", () => {
    const plan = makePlan({
      endAge: 35,
      inflationRate: 0.03,
      floorCents: 500_000,
      accounts: [cash(1_000_000)],
      spending: [amount(300_000, 30, 35)],
    })
    const projection = runProjection(plan)
    const future = inFutureDollars(projection, plan)

    expect(projection.summary).toMatchObject({ depletionAge: 33, floorBreachAge: 31 })
    expect(future.summary).toMatchObject({
      depletionAge: 33,
      floorBreachAge: 31,
      onTrack: false,
    })
    expect(future.startByTaxCents).toEqual(projection.startByTaxCents)
    expect(future.expectedReturn).toBe(projection.expectedReturn)
  })
})
