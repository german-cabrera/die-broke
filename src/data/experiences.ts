import { useLiveQuery } from 'dexie-react-hooks'

import { db } from './db'
import { repository } from './records'
import { experienceInputSchema, type Experience } from './schemas'

const experiences = repository(db.experiences, experienceInputSchema)

export const listExperiences = experiences.list
export const saveExperience = experiences.save
export const deleteExperience = experiences.remove

/** All experiences, oldest first; undefined while loading. Re-renders on change. */
export function useExperiences(): Experience[] | undefined {
  return useLiveQuery(listExperiences)
}
