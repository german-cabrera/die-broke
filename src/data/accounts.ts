import { useLiveQuery } from 'dexie-react-hooks'

import { db } from './db'
import { repository } from './records'
import { accountInputSchema, type Account } from './schemas'

const accounts = repository(db.accounts, accountInputSchema)

export const listAccounts = accounts.list
export const saveAccount = accounts.save
export const deleteAccount = accounts.remove

/** All accounts, oldest first; undefined while loading. Re-renders on change. */
export function useAccounts(): Account[] | undefined {
  return useLiveQuery(listAccounts)
}
