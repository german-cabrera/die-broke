import type { Account, AccountType, Contribution, Plan, YearlyAmount } from '../types'

/** A plan with nothing in it, ages 30-32, for tests to fill in. */
export function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    startAge: 30,
    endAge: 32,
    floorCents: 0,
    targetEndingCents: 0,
    taxRate: 0,
    accounts: [],
    contributions: [],
    leftoverAccountId: null,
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
  income: YearlyAmount,
  into: Account,
  percent: number,
  employerPercent = 0,
): Contribution {
  nextId += 1
  return {
    id: `contribution-${nextId}`,
    accountId: into.id,
    kind: 'percentOfIncome',
    incomeId: income.id,
    percent,
    employerPercent,
  }
}

/** A fixed contribution every year from startAge through endAge. */
export function fixed(
  into: Account,
  yearlyCents: number,
  startAge: number,
  endAge = startAge,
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
