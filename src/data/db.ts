import { Dexie, type Table } from 'dexie'

import type { Account, Contribution, Experience, Income, Profile, Spending } from './schemas'

/** Owner of every record until there are user accounts (milestone 7). */
export const LOCAL_USER_ID = 'local'

/**
 * The browser database (IndexedDB, through Dexie). Only this folder may
 * import it; screens use the hooks and functions exported from src/data.
 * Tables are keyed by the app-generated `id` string.
 */
export const db = new Dexie('die-broke') as Dexie & {
  experiences: Table<Experience, string>
  profiles: Table<Profile, string>
  accounts: Table<Account, string>
  incomes: Table<Income, string>
  spending: Table<Spending, string>
  contributions: Table<Contribution, string>
}

// Each schema change gets a new version below the last one. Never edit a
// released version, or existing browsers can't upgrade their data. A new
// version only lists the tables it adds or changes.
db.version(1).stores({
  experiences: 'id, userId',
})
db.version(2).stores({
  profiles: 'id, userId',
  accounts: 'id, userId',
  incomes: 'id, userId',
  spending: 'id, userId',
})
// Contributions are looked up by account and income, to delete them along
// with what they depend on.
db.version(3).stores({
  contributions: 'id, userId, accountId, incomeId',
})
// Savings first: the profile gains a retirement age and retirement
// spending, and loses the leftover account choice. Income and fixed savings
// that ended the year before the new retirement age now end "at
// retirement", so they follow it when it changes. No indexes change.
db.version(4)
  .stores({})
  .upgrade(async (tx) => {
    const profiles = tx.table<UpgradingProfile, string>('profiles')
    const incomes = tx.table<UpgradingRange, string>('incomes')
    const contributions = tx.table<UpgradingRange & { kind: string }, string>('contributions')
    for (const profile of await profiles.toArray()) {
      const theirIncomes = await incomes.where('userId').equals(profile.userId).toArray()
      const retirementAge = retirementAgeFrom(
        profile.endAge,
        theirIncomes.map((income) => income.endAge),
      )
      await profiles
        .where('id')
        .equals(profile.id)
        .modify((stored) => {
          stored.retirementAge = retirementAge
          stored.retirementSpendingCents = null
          delete stored.leftoverAccountId
        })
      const endsAtRetirement = (range: UpgradingRange) => range.endAge === retirementAge - 1
      await incomes
        .where('userId')
        .equals(profile.userId)
        .filter(endsAtRetirement)
        .modify({ endAge: null })
      await contributions
        .where('userId')
        .equals(profile.userId)
        .filter((contribution) => contribution.kind === 'fixed' && endsAtRetirement(contribution))
        .modify({ endAge: null })
    }
  })

/** A version 3 profile, as the version 4 upgrade reads and fills it. */
interface UpgradingProfile {
  id: string
  userId: string
  endAge: number
  leftoverAccountId?: string
  retirementAge?: number
  retirementSpendingCents?: number | null
}

/** An income or contribution, as the version 4 upgrade reads it. */
interface UpgradingRange {
  id: string
  userId: string
  endAge?: number | null
}

/**
 * The retirement age the version 4 upgrade gives an existing plan: the year
 * after the last income that ends before the plan does, or 65 (never past
 * the plan's end) when none does.
 */
export function retirementAgeFrom(
  planEndAge: number,
  incomeEndAges: (number | null | undefined)[],
): number {
  const ended = incomeEndAges.filter(
    (endAge): endAge is number => typeof endAge === 'number' && endAge < planEndAge,
  )
  return ended.length > 0 ? Math.max(...ended) + 1 : Math.min(65, planEndAge)
}
