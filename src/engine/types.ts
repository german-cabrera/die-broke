/**
 * Inputs and outputs of the projection engine.
 *
 * All money is integer cents in today's dollars, and all rates are real
 * (after inflation) yearly fractions: 0.05 means 5%.
 */

export type AccountType = 'cash' | 'taxable' | '401k' | 'roth' | 'home'

/**
 * How an account's money is taxed: preTax (401k or traditional IRA) is
 * taxed when it comes out; roth and taxable money is already taxed.
 */
export type TaxTreatment = 'preTax' | 'roth' | 'taxable'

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

/**
 * Money you put into an account each year. Into a 401k it comes out of
 * your pay before tax; into any other account, out of take-home pay.
 */
export type Contribution =
  | {
      id: string
      accountId: string
      /** A share of one income, for as long as that income lasts. */
      kind: 'percentOfIncome'
      incomeId: string
      /** Your share, e.g. 0.1 for 10% of that income. */
      percent: number
      /** What your employer adds on top, as a share of the same income. */
      employerPercent: number
    }
  | {
      id: string
      accountId: string
      /** The same amount every year from startAge through endAge. */
      kind: 'fixed'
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
  /** One flat effective tax rate, e.g. 0.22. */
  taxRate: number
  accounts: Account[]
  contributions: Contribution[]
  /**
   * Where each year's leftover take-home pay goes. null picks a default:
   * see leftoverAccount() in projection.ts.
   */
  leftoverAccountId: string | null
  /** Before tax. */
  incomes: YearlyAmount[]
  spending: YearlyAmount[]
  /** Experiences that have ages chosen. */
  experiences: YearlyAmount[]
}

/**
 * One projected year, totalled over every counted account. Always:
 * endCents = startCents + growthCents + incomeCents
 *            + employerContributionsCents - taxesCents - spendingCents
 *            - experiencesCents - extraSpendingCents
 * Your own contributions and withdrawals only move money between your pay
 * and your accounts, so they don't appear in that sum.
 */
export interface YearRow {
  age: number
  startCents: number
  incomeCents: number
  /** Your contributions to 401k accounts, taken from pay before tax. */
  preTaxContributionsCents: number
  /** Your contributions to other accounts, taken from take-home pay. */
  postTaxContributionsCents: number
  /** What your employer added, on top of your pay. */
  employerContributionsCents: number
  /** Tax on income after pre-tax contributions, plus tax on 401k withdrawals. */
  taxesCents: number
  spendingCents: number
  experiencesCents: number
  /** Hypothetical added spending, used to find what's spendable. */
  extraSpendingCents: number
  /**
   * Take-home pay left after your contributions and spending. Positive goes
   * to the leftover account; negative is a shortfall, withdrawn from accounts.
   */
  leftoverCents: number
  /** Taken out of accounts to cover a shortfall, including tax on 401k money. */
  withdrawalsCents: number
  growthCents: number
  endCents: number
  /** Each counted account's balance at the end of the year, by account id. */
  accountEndCents: Record<string, number>
  /** End-of-year balances grouped by how they're taxed. */
  endByTaxCents: Record<TaxTreatment, number>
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
  /**
   * Your accounts' average return at the start, weighted by balance: what
   * spendable assumes, on average.
   */
  expectedReturn: number
  /** Today's balances, before the first year, grouped by how they're taxed. */
  startByTaxCents: Record<TaxTreatment, number>
  rows: YearRow[]
  summary: ProjectionSummary
}
