import type { Account, Spending } from '@/data'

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
  '401k': 'Counted after tax at your tax rate, since that tax is still owed.',
  roth: 'Already taxed, so counted in full.',
  home: "Kept for reference; it isn't counted in the portfolio.",
}

export const spendingKindLabels: Record<Spending['kind'], string> = {
  survival: 'Survival',
  lifestyle: 'Lifestyle',
}
