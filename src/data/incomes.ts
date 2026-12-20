import { useLiveQuery } from 'dexie-react-hooks'

import { db } from './db'
import { repository } from './records'
import { incomeInputSchema, type Income } from './schemas'

const incomes = repository(db.incomes, incomeInputSchema)

export const listIncomes = incomes.list
export const saveIncome = incomes.save

/** Deletes an income with the contributions taken from it, in one transaction. */
export function deleteIncome(id: string): Promise<void> {
  return db.transaction('rw', [db.incomes, db.contributions], async () => {
    await db.contributions.where('incomeId').equals(id).delete()
    await db.incomes.delete(id)
  })
}

/** All income streams, oldest first; undefined while loading. Re-renders on change. */
export function useIncomes(): Income[] | undefined {
  return useLiveQuery(listIncomes)
}
