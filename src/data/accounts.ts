import { useLiveQuery } from 'dexie-react-hooks'

import { db } from './db'
import { repository } from './records'
import { accountInputSchema, type Account } from './schemas'

const accounts = repository(db.accounts, accountInputSchema)

export const listAccounts = accounts.list
export const saveAccount = accounts.save

/**
 * Deletes an account with the contributions into it, and stops using it as
 * the leftover account. All or nothing, in one transaction.
 */
export function deleteAccount(id: string): Promise<void> {
  return db.transaction('rw', [db.accounts, db.contributions, db.profiles], async () => {
    await db.contributions.where('accountId').equals(id).delete()
    await db.profiles
      .filter((profile) => profile.leftoverAccountId === id)
      .modify((profile) => {
        delete profile.leftoverAccountId
      })
    await db.accounts.delete(id)
  })
}

/** All accounts, oldest first; undefined while loading. Re-renders on change. */
export function useAccounts(): Account[] | undefined {
  return useLiveQuery(listAccounts)
}
