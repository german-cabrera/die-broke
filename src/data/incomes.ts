import { useLiveQuery } from 'dexie-react-hooks'

import { db } from './db'
import { repository } from './records'
import { incomeInputSchema, type Income } from './schemas'

const incomes = repository(db.incomes, incomeInputSchema)

export const listIncomes = incomes.list
export const saveIncome = incomes.save
export const deleteIncome = incomes.remove

/** All income streams, oldest first; undefined while loading. Re-renders on change. */
export function useIncomes(): Income[] | undefined {
  return useLiveQuery(listIncomes)
}
