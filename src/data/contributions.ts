import { useLiveQuery } from 'dexie-react-hooks'

import { db } from './db'
import { repository } from './records'
import { contributionInputSchema, type Contribution } from './schemas'

const contributions = repository(db.contributions, contributionInputSchema)

export const listContributions = contributions.list
export const saveContribution = contributions.save
export const deleteContribution = contributions.remove

/** All contributions, oldest first; undefined while loading. Re-renders on change. */
export function useContributions(): Contribution[] | undefined {
  return useLiveQuery(listContributions)
}
