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
