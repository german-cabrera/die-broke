import type {
  Account,
  AccountType,
  Contribution,
  Income,
  Plan,
  Projection,
  ProjectionSummary,
  TaxTreatment,
  YearlyAmount,
  YearRow,
} from './types'

export interface ProjectionOptions {
  /** Added to spending in every year. Negative adds money instead. */
  extraEveryYearCents?: number
  /** Added to spending in the first year only. Negative adds money instead. */
  extraFirstYearCents?: number
  /**
   * Sets the total across your accounts at the start of retirement (now, if
   * you're retired already), keeping each account's share. Used to find how
   * much retirement needs.
   */
  balanceAtRetirementCents?: number
}

/** The id of the cash account the engine adds when the plan has nowhere to put leftover money. */
export const UNASSIGNED_CASH_ID = 'unassigned-cash'

const taxTreatment: Record<Exclude<AccountType, 'home'>, TaxTreatment> = {
  cash: 'taxable',
  taxable: 'taxable',
  '401k': 'preTax',
  roth: 'roth',
}

/** Shortfalls are covered in this order: already-taxed money first, Roth last. */
const withdrawalOrder: AccountType[] = ['cash', 'taxable', '401k', 'roth']

/** An account the projection counts: anything but the home, which isn't money you can spend. */
type CountedAccount = Account & { type: Exclude<AccountType, 'home'> }

function isCounted(account: Account): account is CountedAccount {
  return account.type !== 'home'
}

function countedAccounts(plan: Plan): CountedAccount[] {
  return plan.accounts.filter(isCounted)
}

/**
 * Where a surplus goes, such as Social Security beyond what you spend, and
 * where a shortfall no account can cover shows: the first cash account,
 * otherwise the first brokerage account. With neither, the engine adds an
 * empty cash account that keeps up with inflation: 0% after it.
 */
export function leftoverAccount(plan: Plan): CountedAccount {
  const counted = countedAccounts(plan)
  return (
    counted.find((a) => a.type === 'cash') ??
    counted.find((a) => a.type === 'taxable') ?? {
      id: UNASSIGNED_CASH_ID,
      type: 'cash',
      balanceCents: 0,
      expectedReturn: plan.inflationRate,
    }
  )
}

/**
 * A rate before inflation, as it's quoted, turned into one after inflation:
 * 10% with 3% inflation is about 6.8%. Not just 10% minus 3%: a dollar
 * earning 10% is worth 1.10 dollars a year later, which buy what 1.10 / 1.03
 * dollars buy today.
 *
 * Rounded to 12 decimals to clear floating-point noise, so 8.15% with 3%
 * inflation is exactly 5%. Otherwise a rate a hair under 5% would round some
 * half-cents of growth down instead of up.
 */
export function realRate(rate: number, inflationRate: number): number {
  return Math.round(((1 + rate) / (1 + inflationRate) - 1) * 1e12) / 1e12
}

/**
 * What balances grouped by tax would be worth after tax: pre-tax money still
 * owes your flat rate when it comes out; Roth and taxable money don't.
 */
export function afterTaxCents(byTax: Record<TaxTreatment, number>, taxRate: number): number {
  return byTax.taxable + byTax.roth + Math.round(byTax.preTax * (1 - taxRate))
}

/**
 * The counted accounts' average return before inflation, weighted by
 * starting balance. With nothing to weight by, it's the plain average; with
 * no accounts, 0.
 */
export function averageReturn(plan: Plan): number {
  const counted = countedAccounts(plan)
  if (counted.length === 0) return 0
  const total = counted.reduce((sum, a) => sum + a.balanceCents, 0)
  return total > 0
    ? counted.reduce((sum, a) => sum + a.expectedReturn * a.balanceCents, 0) / total
    : counted.reduce((sum, a) => sum + a.expectedReturn, 0) / counted.length
}

/**
 * Whether age falls in the range, inclusive. A null endAge means until
 * retirement: through the year before retirementAge.
 */
function isActive(
  age: number,
  range: { startAge: number; endAge: number | null },
  retirementAge: number,
): boolean {
  return age >= range.startAge && age <= (range.endAge ?? retirementAge - 1)
}

function totalAt(age: number, amounts: YearlyAmount[], retirementAge: number): number {
  return amounts.reduce(
    (sum, a) => (isActive(age, a, retirementAge) ? sum + a.yearlyCents : sum),
    0,
  )
}

/**
 * One income at this age, in today's dollars, or 0 outside its range. Its
 * raise compounds from its first projected year: its start age, or now if
 * it has already started. Worked out from the entered amount every year,
 * so rounding never builds up.
 */
function incomeAt(income: Income, age: number, plan: Plan): number {
  if (!isActive(age, income, plan.retirementAge)) return 0
  if (income.raiseRate === null) return income.yearlyCents
  const years = age - Math.max(income.startAge, plan.startAge)
  const growth = (1 + realRate(income.raiseRate, plan.inflationRate)) ** years
  return Math.round(income.yearlyCents * growth)
}

/** What you and your employer put in through one contribution at this age. */
function contributionAt(contribution: Contribution, age: number, plan: Plan) {
  if (contribution.kind === 'fixed') {
    return {
      ownCents: isActive(age, contribution, plan.retirementAge) ? contribution.yearlyCents : 0,
      employerCents: 0,
    }
  }
  const income = plan.incomes.find((i) => i.id === contribution.incomeId)
  const incomeCents = income ? incomeAt(income, age, plan) : 0
  return {
    ownCents: Math.round(incomeCents * contribution.percent),
    employerCents: Math.round(incomeCents * contribution.employerPercent),
  }
}

/**
 * Takes neededCents out of the accounts in withdrawal order, without taking
 * any account below zero. 401k money is taxed as it comes out, so more is
 * withdrawn to net the same amount. Adds the withdrawals to flows, and
 * returns the gross withdrawn, the tax on it, and anything still uncovered.
 */
function withdraw(
  neededCents: number,
  accounts: CountedAccount[],
  balances: Map<string, number>,
  flows: Map<string, number>,
  taxRate: number,
) {
  let remaining = neededCents
  let withdrawnCents = 0
  let taxCents = 0
  for (const type of withdrawalOrder) {
    for (const account of accounts.filter((a) => a.type === type)) {
      if (remaining === 0) break
      const flow = flows.get(account.id) ?? 0
      const available = Math.max((balances.get(account.id) ?? 0) + flow, 0)
      if (available === 0) continue
      let gross: number
      let net: number
      if (type === '401k') {
        const grossNeeded = Math.round(remaining / (1 - taxRate))
        gross = Math.min(grossNeeded, available)
        net = gross === grossNeeded ? remaining : gross - Math.round(gross * taxRate)
      } else {
        gross = Math.min(remaining, available)
        net = gross
      }
      flows.set(account.id, flow - gross)
      withdrawnCents += gross
      taxCents += gross - net
      remaining -= net
    }
  }
  return { withdrawnCents, taxCents, uncoveredCents: remaining }
}

/**
 * Projects the plan year by year, from startAge through endAge, tracking
 * each account separately. Each year:
 *
 * 1. Contributions: yours into a 401k come out of pay before tax; yours into
 *    other accounts come out of take-home pay. Employer money is added on top.
 * 2. Income minus pre-tax contributions is taxed at the flat rate.
 * 3. Living money: while working, whatever take-home pay your other
 *    contributions leave (never below zero); once retired, your retirement
 *    spending, or by default what you lived on in your last working year.
 * 4. Take-home pay minus your other contributions, living money, other costs
 *    and experiences is the leftover. A surplus goes to the leftover account.
 *    A shortfall is withdrawn: cash, then brokerage, then 401k (taxed as it
 *    comes out), then Roth. What no account can cover takes the leftover
 *    account below zero.
 * 5. Each account earns its own return, after inflation, on its
 *    start-of-year balance plus half the year's flows into or out of it. A
 *    negative balance earns nothing.
 *
 * Everything is in today's dollars. Incomes change by their raise after
 * inflation; other amounts stay flat in today's dollars.
 */
export function runProjection(plan: Plan, options: ProjectionOptions = {}): Projection {
  if (
    !Number.isInteger(plan.startAge) ||
    !Number.isInteger(plan.endAge) ||
    !Number.isInteger(plan.retirementAge) ||
    plan.endAge < plan.startAge
  ) {
    throw new RangeError(
      `Invalid ages: startAge ${plan.startAge}, endAge ${plan.endAge}, retirementAge ${plan.retirementAge}`,
    )
  }
  if (!(plan.inflationRate > -1)) {
    throw new RangeError(`Invalid inflation rate: ${plan.inflationRate}`)
  }
  const { extraEveryYearCents = 0, extraFirstYearCents = 0, balanceAtRetirementCents } = options
  const retirementStart = Math.max(plan.retirementAge, plan.startAge)

  const leftover = leftoverAccount(plan)
  const counted = countedAccounts(plan)
  const accounts = counted.some((a) => a.id === leftover.id) ? counted : [...counted, leftover]
  const byId = new Map(accounts.map((a) => [a.id, a]))
  const realReturns = new Map(
    accounts.map((a) => [a.id, realRate(a.expectedReturn, plan.inflationRate)]),
  )
  const balances = new Map(accounts.map((a) => [a.id, a.balanceCents]))
  const sum = (values: Iterable<number>) => [...values].reduce((total, v) => total + v, 0)
  const byTax = (cents: (account: CountedAccount) => number) => {
    const totals: Record<TaxTreatment, number> = { preTax: 0, roth: 0, taxable: 0 }
    for (const account of accounts) totals[taxTreatment[account.type]] += cents(account)
    return totals
  }
  const startByTaxCents = byTax((account) => account.balanceCents)

  const rows: YearRow[] = []
  // What retirement spending defaults to: kept up to date while working.
  let lastWorkingLivingCents = 0
  for (let age = plan.startAge; age <= plan.endAge; age++) {
    if (age === retirementStart && balanceAtRetirementCents !== undefined) {
      setTotal(balances, balanceAtRetirementCents, leftover.id)
    }
    const startCents = sum(balances.values())
    const flows = new Map(accounts.map((a) => [a.id, 0]))
    const add = (id: string, cents: number) => flows.set(id, (flows.get(id) ?? 0) + cents)

    // 1. Contributions. Ones into a home or a missing account are ignored.
    let preTaxContributionsCents = 0
    let postTaxContributionsCents = 0
    let employerContributionsCents = 0
    for (const contribution of plan.contributions) {
      const account = byId.get(contribution.accountId)
      if (!account) continue
      const { ownCents, employerCents } = contributionAt(contribution, age, plan)
      if (account.type === '401k') preTaxContributionsCents += ownCents
      else postTaxContributionsCents += ownCents
      employerContributionsCents += employerCents
      add(account.id, ownCents + employerCents)
    }

    // 2. Tax on income, after pre-tax contributions.
    const incomeCents = plan.incomes.reduce((sum, income) => sum + incomeAt(income, age, plan), 0)
    const incomeTaxCents = Math.round(
      Math.max(incomeCents - preTaxContributionsCents, 0) * plan.taxRate,
    )
    const takeHomeCents = incomeCents - preTaxContributionsCents - incomeTaxCents

    // 3. Living money.
    let livingCents: number
    if (age < plan.retirementAge) {
      livingCents = Math.max(takeHomeCents - postTaxContributionsCents, 0)
      lastWorkingLivingCents = livingCents
    } else {
      livingCents = plan.retirementSpendingCents ?? lastWorkingLivingCents
    }

    // 4. The leftover: saved if positive, withdrawn if negative.
    const spendingCents = totalAt(age, plan.spending, plan.retirementAge)
    const experiencesCents = totalAt(age, plan.experiences, plan.retirementAge)
    const extraSpendingCents =
      extraEveryYearCents + (age === plan.startAge ? extraFirstYearCents : 0)
    const leftoverCents =
      takeHomeCents -
      postTaxContributionsCents -
      livingCents -
      spendingCents -
      experiencesCents -
      extraSpendingCents
    let withdrawalsCents = 0
    let withdrawalTaxCents = 0
    if (leftoverCents >= 0) {
      add(leftover.id, leftoverCents)
    } else {
      const result = withdraw(-leftoverCents, accounts, balances, flows, plan.taxRate)
      withdrawalsCents = result.withdrawnCents + result.uncoveredCents
      withdrawalTaxCents = result.taxCents
      add(leftover.id, -result.uncoveredCents)
    }

    // 5. Growth, and the new balances.
    let growthCents = 0
    const accountEndCents: Record<string, number> = {}
    for (const account of accounts) {
      const start = balances.get(account.id) ?? 0
      const flow = flows.get(account.id) ?? 0
      const growth = Math.round(Math.max(start + flow / 2, 0) * (realReturns.get(account.id) ?? 0))
      const end = start + flow + growth
      growthCents += growth
      accountEndCents[account.id] = end
      balances.set(account.id, end)
    }
    const endByTaxCents = byTax((account) => accountEndCents[account.id])

    rows.push({
      age,
      startCents,
      incomeCents,
      preTaxContributionsCents,
      postTaxContributionsCents,
      employerContributionsCents,
      taxesCents: incomeTaxCents + withdrawalTaxCents,
      incomeTaxCents,
      livingCents,
      spendingCents,
      experiencesCents,
      extraSpendingCents,
      leftoverCents,
      withdrawalsCents,
      growthCents,
      endCents: sum(balances.values()),
      accountEndCents,
      endByTaxCents,
    })
  }

  return {
    expectedReturn: averageReturn(plan),
    startByTaxCents,
    rows,
    summary: summarize(plan, rows),
  }
}

/**
 * Sets the total across accounts to totalCents, keeping each account's
 * share. With no shares to keep (nothing positive, or anything overdrawn),
 * it all goes to the leftover account, which also takes the rounding.
 */
function setTotal(balances: Map<string, number>, totalCents: number, leftoverId: string) {
  const values = [...balances.values()]
  const currentCents = values.reduce((total, v) => total + v, 0)
  const keepShares = currentCents > 0 && values.every((v) => v >= 0)
  let assignedCents = 0
  for (const [id, cents] of balances) {
    const share = keepShares ? Math.round((cents * totalCents) / currentCents) : 0
    balances.set(id, share)
    assignedCents += share
  }
  balances.set(leftoverId, (balances.get(leftoverId) ?? 0) + totalCents - assignedCents)
}

function summarize(plan: Plan, rows: YearRow[]): ProjectionSummary {
  let peak = { age: rows[0].age, balanceCents: rows[0].endCents }
  let depletionAge: number | null = null
  let floorBreachAge: number | null = null
  for (const row of rows) {
    if (row.endCents > peak.balanceCents) peak = { age: row.age, balanceCents: row.endCents }
    if (depletionAge === null && row.endCents < 0) depletionAge = row.age
    if (floorBreachAge === null && row.endCents < plan.floorCents) floorBreachAge = row.age
  }
  const endingCents = rows[rows.length - 1].endCents
  return {
    peak,
    depletionAge,
    floorBreachAge,
    endingCents,
    onTrack: floorBreachAge === null && endingCents >= plan.targetEndingCents,
  }
}
