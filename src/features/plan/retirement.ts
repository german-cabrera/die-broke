import type { Account, Contribution, Income } from '@/data'

/**
 * What stops when you retire: incomes set to end then, and the savings that
 * go with them (a share of such an income, or a fixed amount set to end
 * then), named by the account they go into.
 */
export function stopsAtRetirement(
  incomes: Income[],
  contributions: Contribution[],
  accounts: Account[],
): string[] {
  const untilRetirement = incomes.filter((income) => income.endAge === null)
  const incomeIds = new Set(untilRetirement.map((income) => income.id))
  const savingsInto = contributions
    .filter((c) => (c.kind === 'fixed' ? c.endAge === null : incomeIds.has(c.incomeId)))
    .flatMap((c) => accounts.find((account) => account.id === c.accountId)?.name ?? [])
  return [
    ...untilRetirement.map((income) => income.name),
    // One entry per account, however many savings go into it.
    ...new Set(savingsInto.map((name) => `${name} savings`)),
  ]
}
