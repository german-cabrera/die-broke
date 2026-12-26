/**
 * Inputs and outputs of the projection engine.
 *
 * All money is integer cents in today's dollars. Rates are yearly fractions
 * (0.05 means 5%). Returns and raises are given before inflation, the way
 * they're quoted, and the engine takes inflation out of them itself.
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
  /** Expected yearly return before inflation, e.g. 0.1. */
  expectedReturn: number
}

/**
 * An amount in every year from startAge through endAge, inclusive. Used for
 * other costs and experiences; a one-off has startAge === endAge.
 */
export interface YearlyAmount {
  id: string
  yearlyCents: number
  startAge: number
  endAge: number
}

/**
 * Income before tax, every year from startAge through endAge. A null endAge
 * means until you retire: through the year before retirementAge.
 */
export interface Income {
  id: string
  /** In today's dollars, for its first projected year. */
  yearlyCents: number
  startAge: number
  endAge: number | null
  /**
   * The yearly raise before inflation, e.g. 0.05, compounding from its first
   * projected year. null keeps up with inflation: flat in today's dollars.
   */
  raiseRate: number | null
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
      /**
       * The same amount every year from startAge through endAge. A null
       * endAge means until you retire, like an income.
       */
      kind: 'fixed'
      yearlyCents: number
      startAge: number
      endAge: number | null
    }

export interface Plan {
  /** Your age this year: the first projected year. */
  startAge: number
  /** The last age to project. */
  endAge: number
  /**
   * The first age you're retired. Before it, you live on the take-home pay
   * your savings leave; from it, on retirementSpendingCents. At or before
   * startAge means you're already retired.
   */
  retirementAge: number
  /**
   * What you live on each year once retired. null keeps what you lived on in
   * your last working year, or 0 if you're already retired.
   */
  retirementSpendingCents: number | null
  /** No year should end with the portfolio below this. */
  floorCents: number
  /** What you want left at the end of endAge; 0 means die with zero. */
  targetEndingCents: number
  /** One flat effective tax rate, e.g. 0.22. */
  taxRate: number
  /** Yearly inflation, e.g. 0.03: what's taken out of returns and raises. */
  inflationRate: number
  accounts: Account[]
  contributions: Contribution[]
  incomes: Income[]
  /**
   * Other costs: things outside what you live on, like college or a car,
   * paid on top of it.
   */
  spending: YearlyAmount[]
  /** Experiences that have ages chosen. */
  experiences: YearlyAmount[]
}

/**
 * One projected year, totalled over every counted account. Always:
 * endCents = startCents + growthCents + incomeCents
 *            + employerContributionsCents - taxesCents - livingCents
 *            - spendingCents - experiencesCents - extraSpendingCents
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
  /** The part of taxesCents that's on income: what a paycheck shows. */
  incomeTaxCents: number
  /**
   * What you live on. While working, the take-home pay left after your
   * savings; once retired, your retirement spending.
   */
  livingCents: number
  /** Other costs, on top of what you live on. */
  spendingCents: number
  experiencesCents: number
  /** Hypothetical added spending, used to find what's spendable. */
  extraSpendingCents: number
  /**
   * Take-home pay left after your savings, living money, other costs and
   * experiences. Positive goes to the leftover account; negative is a
   * shortfall, withdrawn from accounts. While working, living money takes
   * whatever your savings leave, so this is never positive.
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
   * Your accounts' average return before inflation at the start, weighted by
   * balance: what spendable assumes, on average.
   */
  expectedReturn: number
  /** Today's balances, before the first year, grouped by how they're taxed. */
  startByTaxCents: Record<TaxTreatment, number>
  rows: YearRow[]
  summary: ProjectionSummary
}
