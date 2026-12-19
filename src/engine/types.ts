/**
 * Inputs and outputs of the projection engine.
 *
 * All money is integer cents in today's dollars, and all rates are real
 * (after inflation) yearly fractions: 0.05 means 5%.
 */

export type AccountType = 'cash' | 'taxable' | '401k' | 'roth' | 'home'

export interface Account {
  id: string
  type: AccountType
  balanceCents: number
  /** Expected yearly real return, e.g. 0.05. */
  expectedReturn: number
}

/**
 * An amount in every year from startAge through endAge, inclusive. Used for
 * income, spending and experiences; a one-off has startAge === endAge.
 */
export interface YearlyAmount {
  id: string
  yearlyCents: number
  startAge: number
  endAge: number
}

export interface Plan {
  /** Your age this year: the first projected year. */
  startAge: number
  /** The last age to project. */
  endAge: number
  /** No year should end with the portfolio below this. */
  floorCents: number
  /** What you want left at the end of endAge; 0 means die with zero. */
  targetEndingCents: number
  /** One flat effective tax rate on income, e.g. 0.22. */
  taxRate: number
  accounts: Account[]
  /** Before tax. */
  incomes: YearlyAmount[]
  spending: YearlyAmount[]
  /** Experiences that have ages chosen. */
  experiences: YearlyAmount[]
}

/**
 * One projected year. Always:
 * endCents = startCents + growthCents + incomeCents - taxesCents
 *            - spendingCents - experiencesCents - extraSpendingCents
 */
export interface YearRow {
  age: number
  startCents: number
  growthCents: number
  incomeCents: number
  taxesCents: number
  spendingCents: number
  experiencesCents: number
  /** Hypothetical added spending, used to find what's spendable. */
  extraSpendingCents: number
  endCents: number
}

export interface ProjectionSummary {
  /** The highest end-of-year balance, and the age it happens at. */
  peak: { age: number; balanceCents: number }
  /** First age that ends with a negative balance, or null if the money lasts. */
  depletionAge: number | null
  /** First age that ends below the floor, or null if none does. */
  floorBreachAge: number | null
  /** Balance at the end of endAge. */
  endingCents: number
  /** True when no year ends below the floor and the ending meets the target. */
  onTrack: boolean
}

export interface Projection {
  /** The pooled portfolio's yearly return. */
  expectedReturn: number
  rows: YearRow[]
  summary: ProjectionSummary
}
