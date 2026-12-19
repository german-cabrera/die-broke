import type { Plan, YearlyAmount } from '../types'

/** A plan with nothing in it, ages 30-32, for tests to fill in. */
export function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    startAge: 30,
    endAge: 32,
    floorCents: 0,
    targetEndingCents: 0,
    taxRate: 0,
    accounts: [],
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

/** A cash account holding balanceCents and earning expectedReturn. */
export function cash(balanceCents: number, expectedReturn = 0): Plan['accounts'][number] {
  nextId += 1
  return { id: `account-${nextId}`, type: 'cash', balanceCents, expectedReturn }
}
