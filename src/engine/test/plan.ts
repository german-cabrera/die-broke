import type { Account, AccountType, Contribution, Income, Plan, YearlyAmount } from '../types'

/**
 * A plan with nothing in it, ages 30-32, for tests to fill in. It's retired
 * from the start with nothing to live on, so money goes only where a test
 * puts it: income is saved, and other costs and experiences are withdrawn.
 * Set retirementAge later to test the working years.
 */
export function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    startAge: 30,
    endAge: 32,
    retirementAge: 30,
    retirementSpendingCents: 0,
    floorCents: 0,
    targetEndingCents: 0,
    taxRate: 0,
    inflationRate: 0,
    accounts: [],
    contributions: [],
    incomes: [],
    spending: [],
    experiences: [],
    ...overrides,
  }
}

let nextId = 0

/** A YearlyAmount from startAge through endAge (defaults to a one-off). */
export function amount(yearlyCents: number, startAge: number, endAge = startAge): YearlyAmount {
  nextId += 1
  return { id: `amount-${nextId}`, yearlyCents, startAge, endAge }
}

/**
 * An income from startAge, until retirement unless endAge is given. It keeps
 * up with inflation unless raiseRate is given.
 */
export function income(
  yearlyCents: number,
  startAge: number,
  endAge: number | null = null,
  raiseRate: number | null = null,
): Income {
  nextId += 1
  return { id: `income-${nextId}`, yearlyCents, startAge, endAge, raiseRate }
}

/** An account of any type holding balanceCents and earning expectedReturn. */
export function account(type: AccountType, balanceCents: number, expectedReturn = 0): Account {
  nextId += 1
  return { id: `${type}-${nextId}`, type, balanceCents, expectedReturn }
}

/** A cash account holding balanceCents and earning expectedReturn. */
export function cash(balanceCents: number, expectedReturn = 0): Account {
  return account('cash', balanceCents, expectedReturn)
}

/** A contribution of a share of one income, plus an employer share. */
export function percentOf(
  from: Income,
  into: Account,
  percent: number,
  employerPercent = 0,
): Contribution {
  nextId += 1
  return {
    id: `contribution-${nextId}`,
    accountId: into.id,
    kind: 'percentOfIncome',
    incomeId: from.id,
    percent,
    employerPercent,
  }
}

/** A fixed contribution every year from startAge through endAge; null means until retirement. */
export function fixed(
  into: Account,
  yearlyCents: number,
  startAge: number,
  endAge: number | null = startAge,
): Contribution {
  nextId += 1
  return {
    id: `contribution-${nextId}`,
    accountId: into.id,
    kind: 'fixed',
    yearlyCents,
    startAge,
    endAge,
  }
}
