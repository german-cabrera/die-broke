import type { Account, Plan, Projection, ProjectionSummary, YearlyAmount, YearRow } from './types'

export interface ProjectionOptions {
  /** Added to spending in every year. Negative adds money instead. */
  extraEveryYearCents?: number
  /** Added to spending in the first year only. Negative adds money instead. */
  extraFirstYearCents?: number
}

/**
 * What an account contributes to spendable money. A home isn't spendable,
 * and 401k money still owes tax, so it counts at (1 - taxRate).
 */
function afterTaxCents(account: Account, taxRate: number): number {
  if (account.type === 'home') return 0
  if (account.type === '401k') return Math.round(account.balanceCents * (1 - taxRate))
  return account.balanceCents
}

/**
 * Pools the accounts into one starting balance and one yearly return, each
 * account's return weighted by its after-tax balance. With nothing to weight
 * by, the return is the plain average.
 */
export function poolAccounts(plan: Plan): { balanceCents: number; expectedReturn: number } {
  const pooled = plan.accounts
    .filter((account) => account.type !== 'home')
    .map((account) => ({
      cents: afterTaxCents(account, plan.taxRate),
      rate: account.expectedReturn,
    }))
  if (pooled.length === 0) return { balanceCents: 0, expectedReturn: 0 }

  const balanceCents = pooled.reduce((sum, p) => sum + p.cents, 0)
  const expectedReturn =
    balanceCents > 0
      ? pooled.reduce((sum, p) => sum + p.rate * p.cents, 0) / balanceCents
      : pooled.reduce((sum, p) => sum + p.rate, 0) / pooled.length
  return { balanceCents, expectedReturn }
}

function totalAt(age: number, amounts: YearlyAmount[]): number {
  return amounts.reduce(
    (sum, a) => (age >= a.startAge && age <= a.endAge ? sum + a.yearlyCents : sum),
    0,
  )
}

/**
 * Projects the plan year by year, from startAge through endAge.
 *
 * Cash flow: each year's income minus tax, spending and experiences is added
 * to the portfolio if positive and withdrawn if negative. Cash flows are
 * spread through the year, so returns are earned on the start-of-year
 * balance plus half the year's cash flow. A negative balance earns nothing.
 */
export function runProjection(plan: Plan, options: ProjectionOptions = {}): Projection {
  if (
    !Number.isInteger(plan.startAge) ||
    !Number.isInteger(plan.endAge) ||
    plan.endAge < plan.startAge
  ) {
    throw new RangeError(`Invalid ages: startAge ${plan.startAge}, endAge ${plan.endAge}`)
  }
  const { extraEveryYearCents = 0, extraFirstYearCents = 0 } = options
  const { balanceCents, expectedReturn } = poolAccounts(plan)

  const rows: YearRow[] = []
  let balance = balanceCents
  for (let age = plan.startAge; age <= plan.endAge; age++) {
    const incomeCents = totalAt(age, plan.incomes)
    const taxesCents = Math.round(incomeCents * plan.taxRate)
    const spendingCents = totalAt(age, plan.spending)
    const experiencesCents = totalAt(age, plan.experiences)
    const extraSpendingCents =
      extraEveryYearCents + (age === plan.startAge ? extraFirstYearCents : 0)
    const netCents =
      incomeCents - taxesCents - spendingCents - experiencesCents - extraSpendingCents
    const growthCents = Math.round(Math.max(balance + netCents / 2, 0) * expectedReturn)
    const endCents = balance + netCents + growthCents

    rows.push({
      age,
      startCents: balance,
      growthCents,
      incomeCents,
      taxesCents,
      spendingCents,
      experiencesCents,
      extraSpendingCents,
      endCents,
    })
    balance = endCents
  }

  return { expectedReturn, rows, summary: summarize(plan, rows) }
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
