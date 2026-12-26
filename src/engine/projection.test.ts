import { describe, expect, it } from 'vitest'

import {
  afterTaxCents,
  averageReturn,
  leftoverAccount,
  realRate,
  runProjection,
  UNASSIGNED_CASH_ID,
} from './projection'
import { account, amount, cash, fixed, income, makePlan, percentOf } from './test/plan'

describe('runProjection', () => {
  it('compounds a balance with no money in or out', () => {
    const { rows } = runProjection(makePlan({ accounts: [cash(10_000_000, 0.05)] }))

    expect(rows.map((r) => r.endCents)).toEqual([10_500_000, 11_025_000, 11_576_250])
  })

  it('taxes income at the flat rate and saves the rest', () => {
    const { rows } = runProjection(makePlan({ taxRate: 0.2, incomes: [income(5_000_000, 30, 32)] }))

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
      incomes: [income(1_000_000, 30, 30)],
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

  it('keeps every row balanced, chained, and split correctly across accounts', () => {
    const salary = income(9_000_000, 30)
    const k401 = account('401k', 10_000_000, 0.05)
    const roth = account('roth', 3_000_000, 0.06)
    const plan = makePlan({
      endAge: 60,
      retirementAge: 51,
      retirementSpendingCents: null,
      taxRate: 0.22,
      accounts: [
        cash(2_000_000, 0.01),
        account('taxable', 25_000_000, 0.05),
        k401,
        roth,
        account('home', 50_000_000, 0.03),
      ],
      contributions: [percentOf(salary, k401, 0.1, 0.05), fixed(roth, 650_000, 30, null)],
      incomes: [salary],
      spending: [amount(500_000, 30, 60)],
      experiences: [amount(800_000, 35), amount(300_000, 40, 45)],
    })
    const { rows } = runProjection(plan, {
      extraEveryYearCents: 100_000,
      extraFirstYearCents: 50_000,
    })

    rows.forEach((r, i) => {
      const flows =
        r.incomeCents +
        r.employerContributionsCents -
        r.taxesCents -
        r.livingCents -
        r.spendingCents -
        r.experiencesCents -
        r.extraSpendingCents
      expect(r.endCents).toBe(r.startCents + r.growthCents + flows)
      if (i > 0) expect(r.startCents).toBe(rows[i - 1].endCents)
      const byAccount = Object.values(r.accountEndCents).reduce((a, b) => a + b, 0)
      const byTax = r.endByTaxCents.preTax + r.endByTaxCents.roth + r.endByTaxCents.taxable
      expect(byAccount).toBe(r.endCents)
      expect(byTax).toBe(r.endCents)
      expect(Number.isInteger(r.endCents)).toBe(true)
    })
    expect(rows[0].extraSpendingCents).toBe(150_000)
    expect(rows[1].extraSpendingCents).toBe(100_000)
    // Working through 50: living money takes what savings leave, so nothing is left over.
    expect(rows.slice(0, 21).every((r) => r.leftoverCents <= 0)).toBe(true)
    // Retired from 51: the same living money, now withdrawn.
    expect(rows[21].livingCents).toBe(rows[20].livingCents)
    expect(rows[21].withdrawalsCents).toBeGreaterThan(0)
  })

  it('matches the worked example in docs/engine.md', () => {
    const brokerage = account('taxable', 25_000_000, 0.05)
    const plan = makePlan({
      startAge: 35,
      endAge: 35,
      retirementAge: 55,
      retirementSpendingCents: null,
      taxRate: 0.22,
      accounts: [brokerage],
      contributions: [fixed(brokerage, 1_200_000, 35, null)],
      incomes: [income(9_000_000, 35)],
      experiences: [amount(800_000, 35)],
    })

    expect(runProjection(plan).rows[0]).toMatchObject({
      taxesCents: 1_980_000,
      incomeTaxCents: 1_980_000,
      livingCents: 5_820_000,
      leftoverCents: -800_000,
      withdrawalsCents: 800_000,
      growthCents: 1_260_000,
      endCents: 26_660_000,
    })
  })

  it('matches the 401k worked example in docs/engine.md', () => {
    const salary = income(9_000_000, 35)
    const brokerage = account('taxable', 25_000_000, 0.05)
    const k401 = account('401k', 0, 0.05)
    const plan = makePlan({
      startAge: 35,
      endAge: 35,
      retirementAge: 55,
      retirementSpendingCents: null,
      taxRate: 0.22,
      accounts: [brokerage, k401],
      contributions: [percentOf(salary, k401, 0.1, 0.04), fixed(brokerage, 1_200_000, 35, null)],
      incomes: [salary],
      experiences: [amount(800_000, 35)],
    })
    const [row] = runProjection(plan).rows

    expect(row).toMatchObject({
      preTaxContributionsCents: 900_000,
      employerContributionsCents: 360_000,
      taxesCents: 1_782_000,
      incomeTaxCents: 1_782_000,
      livingCents: 5_118_000,
      leftoverCents: -800_000,
      endCents: 27_951_500,
    })
    expect(row.accountEndCents).toEqual({ [brokerage.id]: 26_660_000, [k401.id]: 1_291_500 })
  })

  it('rejects an end age before the start age', () => {
    expect(() => runProjection(makePlan({ startAge: 40, endAge: 39 }))).toThrow(RangeError)
  })

  it('rejects a retirement age that is not a whole number', () => {
    expect(() => runProjection(makePlan({ retirementAge: 55.5 }))).toThrow(RangeError)
  })
})

describe('projection summary', () => {
  it('finds the peak, and when the money runs out', () => {
    // Saves $20,000 a year at ages 30-31, then spends $15,000 a year.
    const plan = makePlan({
      endAge: 34,
      incomes: [income(2_000_000, 30, 31)],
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

describe('accounts', () => {
  it('grows each account at its own return', () => {
    const savings = cash(1_000_000, 0)
    const brokerage = account('taxable', 10_000_000, 0.05)
    const { rows } = runProjection(makePlan({ endAge: 30, accounts: [savings, brokerage] }))

    expect(rows[0].accountEndCents).toEqual({
      [savings.id]: 1_000_000,
      [brokerage.id]: 10_500_000,
    })
    expect(rows[0].endCents).toBe(11_500_000)
  })

  it('leaves out the home: never counted, never withdrawn', () => {
    const home = account('home', 50_000_000, 0.03)
    const savings = cash(100_000)
    const plan = makePlan({
      endAge: 30,
      accounts: [home, savings],
      spending: [amount(300_000, 30)],
    })
    const { rows } = runProjection(plan)

    expect(rows[0].accountEndCents).toEqual({ [savings.id]: -200_000 })
    expect(rows[0].endCents).toBe(-200_000)
  })

  it('counts pre-tax money at what it would be worth after tax', () => {
    expect(afterTaxCents({ preTax: 10_000, roth: 2_000, taxable: 3_000 }, 0.25)).toBe(12_500)
    expect(afterTaxCents({ preTax: 0, roth: 0, taxable: -500 }, 0.25)).toBe(-500)
  })

  it("groups today's balances by how they are taxed, leaving out the home", () => {
    const plan = makePlan({
      accounts: [
        cash(100),
        account('taxable', 200),
        account('401k', 400),
        account('roth', 800),
        account('home', 1_600),
      ],
    })

    expect(runProjection(plan).startByTaxCents).toEqual({ preTax: 400, roth: 800, taxable: 300 })
  })

  it('groups balances by how they are taxed', () => {
    const plan = makePlan({
      endAge: 30,
      accounts: [cash(100), account('taxable', 200), account('401k', 400), account('roth', 800)],
    })

    expect(runProjection(plan).rows[0].endByTaxCents).toEqual({
      preTax: 400,
      roth: 800,
      taxable: 300,
    })
  })
})

describe('leftover money', () => {
  it('defaults to the first cash account, then the first brokerage account', () => {
    const savings = cash(0)
    const brokerage = account('taxable', 0)
    const k401 = account('401k', 0)

    expect(leftoverAccount(makePlan({ accounts: [k401, brokerage, savings] }))).toBe(savings)
    expect(leftoverAccount(makePlan({ accounts: [k401, brokerage] }))).toBe(brokerage)
  })

  it('is never the home', () => {
    const home = account('home', 0)

    expect(leftoverAccount(makePlan({ accounts: [home, cash(0)] })).type).toBe('cash')
    expect(leftoverAccount(makePlan({ accounts: [home] })).id).toBe(UNASSIGNED_CASH_ID)
  })

  it('goes to an added cash account at 0% when there is nowhere else', () => {
    const plan = makePlan({
      endAge: 30,
      accounts: [account('401k', 0, 0.05)],
      incomes: [income(1_000_000, 30, 30)],
    })
    const { rows } = runProjection(plan)

    expect(rows[0].accountEndCents[UNASSIGNED_CASH_ID]).toBe(1_000_000)
  })

  it('keeps the added cash account up with inflation', () => {
    const plan = makePlan({
      endAge: 31,
      inflationRate: 0.03,
      incomes: [income(1_000_000, 30, 30)],
    })
    const { rows } = runProjection(plan)

    expect(rows[1]).toMatchObject({ growthCents: 0, endCents: 1_000_000 })
  })
})

describe('contributions', () => {
  it('takes 401k contributions before tax, with the employer match on top', () => {
    // $100,000 salary, 10% to the 401k plus a 4% match, taxed at 20%:
    // tax is 20% of $90,000, and the leftover $72,000 goes to cash.
    const salary = income(10_000_000, 30, 30)
    const k401 = account('401k', 0)
    const savings = cash(0)
    const plan = makePlan({
      endAge: 30,
      taxRate: 0.2,
      accounts: [k401, savings],
      contributions: [percentOf(salary, k401, 0.1, 0.04)],
      incomes: [salary],
    })
    const [row] = runProjection(plan).rows

    expect(row).toMatchObject({
      preTaxContributionsCents: 1_000_000,
      employerContributionsCents: 400_000,
      taxesCents: 1_800_000,
      leftoverCents: 7_200_000,
      endCents: 8_600_000,
    })
    expect(row.accountEndCents).toEqual({ [k401.id]: 1_400_000, [savings.id]: 7_200_000 })
  })

  it('takes contributions to other accounts out of take-home pay', () => {
    const roth = account('roth', 0)
    const savings = cash(0)
    const plan = makePlan({
      endAge: 30,
      taxRate: 0.2,
      accounts: [roth, savings],
      contributions: [fixed(roth, 600_000, 30)],
      incomes: [income(5_000_000, 30, 30)],
    })
    const [row] = runProjection(plan).rows

    expect(row).toMatchObject({
      postTaxContributionsCents: 600_000,
      taxesCents: 1_000_000,
      leftoverCents: 3_400_000,
    })
    expect(row.accountEndCents).toEqual({ [roth.id]: 600_000, [savings.id]: 3_400_000 })
  })

  it('stops a percent contribution when its income ends, and a fixed one after its ages', () => {
    const salary = income(1_000_000, 30, 30)
    const k401 = account('401k', 0)
    const roth = account('roth', 0)
    const plan = makePlan({
      endAge: 31,
      accounts: [k401, roth],
      contributions: [percentOf(salary, k401, 0.1), fixed(roth, 50_000, 31)],
      incomes: [salary],
    })
    const { rows } = runProjection(plan)

    expect(rows.map((r) => [r.preTaxContributionsCents, r.postTaxContributionsCents])).toEqual([
      [100_000, 0],
      [0, 50_000],
    ])
  })

  it('ignores contributions into a home or a missing account', () => {
    const home = account('home', 0)
    const plan = makePlan({
      endAge: 30,
      accounts: [home],
      contributions: [
        fixed(home, 100_000, 30),
        { ...fixed(home, 100_000, 30), accountId: 'missing' },
      ],
      incomes: [income(1_000_000, 30, 30)],
    })
    const [row] = runProjection(plan).rows

    expect(row.postTaxContributionsCents).toBe(0)
    expect(row.leftoverCents).toBe(1_000_000)
  })
})

describe('living money', () => {
  // Working at 30 and 31, retired from 32 unless a test says otherwise.
  const working = { retirementAge: 32, retirementSpendingCents: null }

  it('is the take-home pay your savings leave, while working', () => {
    const savings = cash(0)
    const plan = makePlan({
      ...working,
      endAge: 30,
      taxRate: 0.2,
      accounts: [savings],
      contributions: [fixed(savings, 600_000, 30, null)],
      incomes: [income(5_000_000, 30)],
    })

    // Take-home 50,000 - 10,000 = 40,000, of which 6,000 is saved.
    expect(runProjection(plan).rows[0]).toMatchObject({
      livingCents: 3_400_000,
      leftoverCents: 0,
      endCents: 600_000,
    })
  })

  it('is never below zero: savings beyond take-home pay are withdrawn', () => {
    const savings = cash(2_000_000)
    const roth = account('roth', 0)
    const plan = makePlan({
      ...working,
      endAge: 30,
      accounts: [savings, roth],
      contributions: [fixed(roth, 1_500_000, 30)],
      incomes: [income(1_000_000, 30)],
    })
    const [row] = runProjection(plan).rows

    expect(row).toMatchObject({ livingCents: 0, withdrawalsCents: 500_000, endCents: 3_000_000 })
    expect(row.accountEndCents).toEqual({ [savings.id]: 1_500_000, [roth.id]: 1_500_000 })
  })

  it('leaves other costs and experiences to be paid from accounts while working', () => {
    const plan = makePlan({
      ...working,
      endAge: 30,
      accounts: [cash(3_000_000)],
      incomes: [income(5_000_000, 30)],
      spending: [amount(1_000_000, 30)],
      experiences: [amount(500_000, 30)],
    })

    expect(runProjection(plan).rows[0]).toMatchObject({
      livingCents: 5_000_000,
      withdrawalsCents: 1_500_000,
      endCents: 1_500_000,
    })
  })

  it("keeps the last working year's amount once retired, unless retirement spending is set", () => {
    const savings = cash(10_000_000)
    const plan = makePlan({
      ...working,
      taxRate: 0.2,
      accounts: [savings],
      contributions: [fixed(savings, 400_000, 30, null)],
      incomes: [income(5_000_000, 30)],
    })
    const { rows } = runProjection(plan)

    // The salary and the savings stop at retirement, and living money carries on.
    expect(rows.map((r) => [r.incomeCents, r.postTaxContributionsCents, r.livingCents])).toEqual([
      [5_000_000, 400_000, 3_600_000],
      [5_000_000, 400_000, 3_600_000],
      [0, 0, 3_600_000],
    ])
    expect(rows.map((r) => r.endCents)).toEqual([10_400_000, 10_800_000, 7_200_000])

    const set = runProjection({ ...plan, retirementSpendingCents: 2_000_000 }).rows[2]
    expect(set).toMatchObject({ livingCents: 2_000_000, endCents: 8_800_000 })
  })

  it('moves income and savings that end at retirement with the retirement age', () => {
    const salary = income(5_000_000, 30)
    const k401 = account('401k', 0)
    const plan = makePlan({
      ...working,
      accounts: [cash(0), k401],
      contributions: [percentOf(salary, k401, 0.1)],
      incomes: [salary, income(100_000, 30, 32)],
    })
    const byAge = (retirementAge: number) =>
      runProjection({ ...plan, retirementAge }).rows.map((r) => [
        r.incomeCents,
        r.preTaxContributionsCents,
      ])

    expect(byAge(32)).toEqual([
      [5_100_000, 500_000],
      [5_100_000, 500_000],
      [100_000, 0],
    ])
    // Retiring a year earlier ends the salary, and its 401k savings, a year
    // earlier. The income with its own end age doesn't move.
    expect(byAge(31)).toEqual([
      [5_100_000, 500_000],
      [100_000, 0],
      [100_000, 0],
    ])
  })

  it('is your retirement spending from the first year when already retired, or 0 if unset', () => {
    const plan = makePlan({
      endAge: 30,
      retirementAge: 25,
      retirementSpendingCents: 1_000_000,
      accounts: [cash(5_000_000)],
      // A salary that ended at retirement, and Social Security with its own ages.
      incomes: [income(9_000_000, 20), income(400_000, 30, 30)],
    })

    expect(runProjection(plan).rows[0]).toMatchObject({
      incomeCents: 400_000,
      livingCents: 1_000_000,
      endCents: 4_400_000,
    })
    expect(runProjection({ ...plan, retirementSpendingCents: null }).rows[0]).toMatchObject({
      livingCents: 0,
      endCents: 5_400_000,
    })
  })
})

describe('withdrawals', () => {
  it('covers a shortfall from cash, then brokerage, then 401k (taxed), keeping Roth for last', () => {
    // $10,000 short at a 25% rate: $1,000 from cash and $2,000 from the
    // brokerage leave $7,000, which takes $9,333.33 of 401k money to net.
    const roth = account('roth', 1_000_000)
    const k401 = account('401k', 1_000_000)
    const brokerage = account('taxable', 200_000)
    const savings = cash(100_000)
    const plan = makePlan({
      endAge: 30,
      taxRate: 0.25,
      accounts: [roth, k401, brokerage, savings],
      spending: [amount(1_000_000, 30)],
    })
    const [row] = runProjection(plan).rows

    expect(row).toMatchObject({
      leftoverCents: -1_000_000,
      withdrawalsCents: 1_233_333,
      // All of it is tax on the 401k withdrawal; there's no income.
      taxesCents: 233_333,
      incomeTaxCents: 0,
      endCents: 1_066_667,
    })
    expect(row.accountEndCents).toEqual({
      [roth.id]: 1_000_000,
      [k401.id]: 66_667,
      [brokerage.id]: 0,
      [savings.id]: 0,
    })
  })

  it('takes the leftover account below zero when nothing else can cover it', () => {
    // The whole $4,000 401k nets $3,000 after 25% tax; the other $3,000
    // of the $6,000 shortfall is left owing in the added cash account.
    const plan = makePlan({
      endAge: 30,
      taxRate: 0.25,
      accounts: [account('401k', 400_000)],
      spending: [amount(600_000, 30)],
    })
    const { rows, summary } = runProjection(plan)

    expect(rows[0]).toMatchObject({ withdrawalsCents: 700_000, taxesCents: 100_000 })
    expect(rows[0].accountEndCents[UNASSIGNED_CASH_ID]).toBe(-300_000)
    expect(summary.depletionAge).toBe(30)
  })
})

describe('inflation', () => {
  it('turns a rate before inflation into one after it', () => {
    expect(realRate(0.1, 0.03)).toBeCloseTo(0.067961, 6)
    expect(realRate(0.03, 0.03)).toBe(0)
    // Exact, without floating-point noise: 1.0815 / 1.03 is 1.04999999999999982.
    expect(realRate(0.0815, 0.03)).toBe(0.05)
    expect(realRate(0.05, 0)).toBe(0.05)
  })

  it('grows each account by its return after inflation', () => {
    // $100,000 at 10% with 3% inflation: 1.10 / 1.03 = 1.067961..., so
    // $6,796.12 of growth in today's dollars. Cash at 0% loses $291.26 of
    // its $10,000: 1 / 1.03 = 0.970874...
    const brokerage = account('taxable', 10_000_000, 0.1)
    const savings = cash(1_000_000, 0)
    const plan = makePlan({ endAge: 30, inflationRate: 0.03, accounts: [brokerage, savings] })
    const [row] = runProjection(plan).rows

    expect(row.accountEndCents).toEqual({
      [brokerage.id]: 10_679_612,
      [savings.id]: 970_874,
    })
  })

  it('raises an income by its raise after inflation, and savings that are a share of it', () => {
    // $100,000 with 5% raises and 3% inflation grows 1.05 / 1.03 a year in
    // today's dollars: $101,941.75, then $103,921.20.
    const k401 = account('401k', 0)
    const salary = income(10_000_000, 30, null, 0.05)
    const plan = makePlan({
      retirementAge: 33,
      inflationRate: 0.03,
      accounts: [k401],
      incomes: [salary],
      contributions: [percentOf(salary, k401, 0.1)],
    })
    const { rows } = runProjection(plan)

    expect(rows.map((row) => row.incomeCents)).toEqual([10_000_000, 10_194_175, 10_392_120])
    expect(rows.map((row) => row.preTaxContributionsCents)).toEqual([
      1_000_000, 1_019_418, 1_039_212,
    ])
  })

  it('keeps an income flat when its raise is blank or matches inflation', () => {
    const plan = makePlan({
      retirementAge: 33,
      inflationRate: 0.03,
      incomes: [income(5_000_000, 30), income(1_000_000, 30, null, 0.03)],
    })

    expect(runProjection(plan).rows.map((row) => row.incomeCents)).toEqual([
      6_000_000, 6_000_000, 6_000_000,
    ])
  })

  it('shrinks a pension with no raise, from when it starts', () => {
    // $20,000 a year from 31 with no cost-of-living increase: worth
    // $20,000 / 1.03 = $19,417.48 of today's dollars a year later.
    const plan = makePlan({
      inflationRate: 0.03,
      incomes: [income(2_000_000, 31, 32, 0)],
    })

    expect(runProjection(plan).rows.map((row) => row.incomeCents)).toEqual([
      0, 2_000_000, 1_941_748,
    ])
  })

  it('compounds a raise from now for an income that started in the past', () => {
    const plan = makePlan({
      retirementAge: 33,
      inflationRate: 0.03,
      incomes: [income(10_000_000, 25, null, 0.05)],
    })

    expect(runProjection(plan).rows[0].incomeCents).toBe(10_000_000)
  })

  it('rejects inflation of -100% or less', () => {
    expect(() => runProjection(makePlan({ inflationRate: -1 }))).toThrow(RangeError)
  })
})

describe('averageReturn', () => {
  it('weights each return by balance, leaving out the home', () => {
    const plan = makePlan({
      accounts: [
        cash(10_000_000, 0),
        account('401k', 30_000_000, 0.08),
        account('home', 90_000_000, 0.5),
      ],
    })

    expect(averageReturn(plan)).toBeCloseTo(0.06, 10)
  })

  it('averages the returns when every balance is zero', () => {
    expect(averageReturn(makePlan({ accounts: [cash(0, 0.04), cash(0, 0.06)] }))).toBeCloseTo(
      0.05,
      10,
    )
  })

  it('is zero without accounts', () => {
    expect(averageReturn(makePlan())).toBe(0)
  })
})
