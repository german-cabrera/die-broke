import { describe, expect, it } from 'vitest'

import { poolAccounts, runProjection } from './projection'
import { amount, cash, makePlan } from './test/plan'

describe('runProjection', () => {
  it('compounds a balance with no money in or out', () => {
    const { rows } = runProjection(makePlan({ accounts: [cash(10_000_000, 0.05)] }))

    expect(rows.map((r) => r.endCents)).toEqual([10_500_000, 11_025_000, 11_576_250])
  })

  it('taxes income at the flat rate and saves the rest', () => {
    const { rows } = runProjection(makePlan({ taxRate: 0.2, incomes: [amount(5_000_000, 30, 32)] }))

    expect(rows[0]).toMatchObject({
      incomeCents: 5_000_000,
      taxesCents: 1_000_000,
      endCents: 4_000_000,
    })
    expect(rows[2].endCents).toBe(12_000_000)
  })

  it('withdraws spending and experiences only in their years', () => {
    const plan = makePlan({
      accounts: [cash(10_000_000)],
      spending: [amount(1_000_000, 31, 32)],
      experiences: [amount(600_000, 31)],
    })
    const { rows } = runProjection(plan)

    expect(rows.map((r) => [r.spendingCents, r.experiencesCents])).toEqual([
      [0, 0],
      [1_000_000, 600_000],
      [1_000_000, 0],
    ])
    expect(rows.map((r) => r.endCents)).toEqual([10_000_000, 8_400_000, 7_400_000])
  })

  it("earns returns on half of the year's cash flow", () => {
    // $10,000 of income spread through the year earns half a year at 10%.
    const plan = makePlan({
      endAge: 30,
      accounts: [cash(0, 0.1)],
      incomes: [amount(1_000_000, 30)],
    })

    expect(runProjection(plan).rows[0]).toMatchObject({ growthCents: 50_000, endCents: 1_050_000 })
  })

  it('earns nothing on a negative balance', () => {
    // Year 30: growth on (1,000,000 - 1,500,000 / 2) at 10% is 25,000.
    // Year 31 starts negative, so it earns nothing.
    const plan = makePlan({
      endAge: 31,
      accounts: [cash(1_000_000, 0.1)],
      spending: [amount(1_500_000, 30, 31)],
    })
    const { rows } = runProjection(plan)

    expect(rows.map((r) => [r.growthCents, r.endCents])).toEqual([
      [25_000, -475_000],
      [0, -1_975_000],
    ])
  })

  it('keeps every row balanced and chained to the next', () => {
    const plan = makePlan({
      endAge: 60,
      taxRate: 0.22,
      accounts: [cash(25_000_000, 0.05)],
      incomes: [amount(9_000_000, 30, 50)],
      spending: [amount(4_500_000, 30, 60)],
      experiences: [amount(800_000, 35), amount(300_000, 40, 45)],
    })
    const { rows } = runProjection(plan, {
      extraEveryYearCents: 100_000,
      extraFirstYearCents: 50_000,
    })

    rows.forEach((r, i) => {
      const flows =
        r.incomeCents - r.taxesCents - r.spendingCents - r.experiencesCents - r.extraSpendingCents
      expect(r.endCents).toBe(r.startCents + r.growthCents + flows)
      if (i > 0) expect(r.startCents).toBe(rows[i - 1].endCents)
      expect(Number.isInteger(r.endCents)).toBe(true)
    })
    expect(rows[0].extraSpendingCents).toBe(150_000)
    expect(rows[1].extraSpendingCents).toBe(100_000)
  })

  it('matches the worked example in docs/engine.md', () => {
    const plan = makePlan({
      startAge: 35,
      endAge: 35,
      taxRate: 0.22,
      accounts: [cash(25_000_000, 0.05)],
      incomes: [amount(9_000_000, 35)],
      spending: [amount(4_500_000, 35)],
      experiences: [amount(800_000, 35)],
    })

    expect(runProjection(plan).rows[0]).toMatchObject({
      taxesCents: 1_980_000,
      growthCents: 1_293_000,
      endCents: 28_013_000,
    })
  })

  it('rejects an end age before the start age', () => {
    expect(() => runProjection(makePlan({ startAge: 40, endAge: 39 }))).toThrow(RangeError)
  })
})

describe('projection summary', () => {
  it('finds the peak, and when the money runs out', () => {
    // Saves $20,000 a year at ages 30-31, then spends $15,000 a year.
    const plan = makePlan({
      endAge: 34,
      incomes: [amount(2_000_000, 30, 31)],
      spending: [amount(1_500_000, 32, 34)],
    })
    const { summary } = runProjection(plan)

    // Ends at 2M, 4M (peak), 2.5M, 1M, then -0.5M.
    expect(summary.peak).toEqual({ age: 31, balanceCents: 4_000_000 })
    expect(summary.depletionAge).toBe(34)
    expect(summary.endingCents).toBe(-500_000)
    expect(summary.onTrack).toBe(false)
  })

  it('reports the first year below the floor', () => {
    const plan = makePlan({
      floorCents: 500_000,
      accounts: [cash(1_000_000)],
      spending: [amount(300_000, 30, 32)],
    })
    const { summary } = runProjection(plan)

    // Ends at 700,000, then 400,000 (below the floor), then 100,000.
    expect(summary.floorBreachAge).toBe(31)
    expect(summary.depletionAge).toBeNull()
    expect(summary.onTrack).toBe(false)
  })

  it('is on track when it stays above the floor and meets the target', () => {
    const plan = makePlan({
      targetEndingCents: 100_000,
      accounts: [cash(1_000_000)],
      spending: [amount(300_000, 30, 32)],
    })

    expect(runProjection(plan).summary.onTrack).toBe(true)
  })
})

describe('poolAccounts', () => {
  it('leaves out the home and counts 401k money after tax', () => {
    const plan = makePlan({
      taxRate: 0.25,
      accounts: [
        { id: 'home', type: 'home', balanceCents: 50_000_000, expectedReturn: 0.03 },
        { id: '401k', type: '401k', balanceCents: 10_000_000, expectedReturn: 0.05 },
        { id: 'roth', type: 'roth', balanceCents: 5_000_000, expectedReturn: 0.05 },
      ],
    })

    expect(poolAccounts(plan).balanceCents).toBe(12_500_000)
  })

  it('weights each return by after-tax balance', () => {
    const plan = makePlan({
      accounts: [
        cash(10_000_000, 0),
        { ...cash(30_000_000), type: 'taxable', expectedReturn: 0.08 },
      ],
    })

    expect(poolAccounts(plan).expectedReturn).toBeCloseTo(0.06, 10)
  })

  it('averages the returns when every balance is zero', () => {
    expect(
      poolAccounts(makePlan({ accounts: [cash(0, 0.04), cash(0, 0.06)] })).expectedReturn,
    ).toBeCloseTo(0.05, 10)
  })

  it('has no balance and no return without accounts', () => {
    expect(poolAccounts(makePlan())).toEqual({ balanceCents: 0, expectedReturn: 0 })
  })
})
