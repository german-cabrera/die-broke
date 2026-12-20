import { useLiveQuery } from 'dexie-react-hooks'

import { db } from './db'
import { repository } from './records'
import { spendingInputSchema, type Spending } from './schemas'

const spending = repository(db.spending, spendingInputSchema)

export const listSpending = spending.list
export const saveSpending = spending.save
export const deleteSpending = spending.remove

/** All spending, oldest first; undefined while loading. Re-renders on change. */
export function useSpending(): Spending[] | undefined {
  return useLiveQuery(listSpending)
}
