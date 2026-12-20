import type { Account, Contribution, Spending } from '@/data'

export const accountTypeLabels: Record<Account['type'], string> = {
  cash: 'Cash',
  taxable: 'Taxable brokerage',
  '401k': '401(k) or traditional IRA',
  roth: 'Roth IRA or Roth 401(k)',
  home: 'Home',
}

/** What each account type means for the projection. */
export const accountTypeHints: Record<Account['type'], string> = {
  cash: 'Checking, savings and money market accounts.',
  taxable: 'Investments with no tax benefit.',
  '401k':
    'Pre-tax money: taxed at your tax rate when it comes out. Add what you put in under Savings.',
  roth: 'Already taxed, so counted in full.',
  home: "Kept for reference; it isn't counted in the portfolio.",
}

export const spendingKindLabels: Record<Spending['kind'], string> = {
  survival: 'Survival',
  lifestyle: 'Lifestyle',
}

export const contributionKindLabels: Record<Contribution['kind'], string> = {
  percentOfIncome: 'A share of an income',
  fixed: 'A fixed amount',
}
