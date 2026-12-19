import { useLiveQuery } from 'dexie-react-hooks'

import { db, LOCAL_USER_ID } from './db'
import type { Experience, ExperienceInput } from './types'

/**
 * All experiences, oldest first. Returns undefined until the first read
 * finishes, then re-renders the caller whenever the data changes.
 */
export function useExperiences(): Experience[] | undefined {
  return useLiveQuery(() =>
    db.experiences.where('userId').equals(LOCAL_USER_ID).sortBy('createdAt'),
  )
}

/** Creates an experience, or updates it when an id is given. Returns its id. */
export async function saveExperience(input: ExperienceInput, id?: string): Promise<string> {
  const now = new Date().toISOString()
  if (id) {
    await db.experiences.update(id, { ...input, updatedAt: now })
    return id
  }
  const experience: Experience = {
    ...input,
    id: crypto.randomUUID(),
    userId: LOCAL_USER_ID,
    createdAt: now,
    updatedAt: now,
  }
  await db.experiences.add(experience)
  return experience.id
}

export async function deleteExperience(id: string): Promise<void> {
  await db.experiences.delete(id)
}
