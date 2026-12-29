import { useLiveQuery } from 'dexie-react-hooks'

import { db, LOCAL_USER_ID } from './db'
import { repository } from './records'
import { seasonInputSchema, type Season, type SeasonInput } from './schemas'

const seasons = repository(db.seasons, seasonInputSchema)

/** The current user's seasons, youngest first. */
export function listSeasons(): Promise<Season[]> {
  return db.seasons.where('userId').equals(LOCAL_USER_ID).sortBy('startAge')
}

/**
 * Creates a season, or updates it when an id is given. Returns its id.
 * Refuses one that overlaps another season; its experiences follow it if
 * its ages change.
 */
export function saveSeason(input: SeasonInput, id?: string): Promise<string> {
  return db.transaction('rw', db.seasons, async () => {
    const season = seasonInputSchema.parse(input)
    const overlapped = (await listSeasons()).find(
      (other) =>
        other.id !== id && season.startAge <= other.endAge && other.startAge <= season.endAge,
    )
    if (overlapped) {
      throw new Error(
        `It overlaps ${overlapped.name} (${overlapped.startAge} to ${overlapped.endAge})`,
      )
    }
    return seasons.save(season, id)
  })
}

/** Adds several seasons, such as the suggested ones: all of them, or none. */
export function addSeasons(inputs: SeasonInput[]): Promise<string[]> {
  return db.transaction('rw', db.seasons, async () => {
    const ids: string[] = []
    for (const input of inputs) ids.push(await saveSeason(input))
    return ids
  })
}

/** Deletes a season. Its experiences are kept, moved to someday. All or nothing. */
export function deleteSeason(id: string): Promise<void> {
  return db.transaction('rw', [db.seasons, db.experiences], async () => {
    await db.experiences
      .where('seasonId')
      .equals(id)
      .modify({ seasonId: null, updatedAt: new Date().toISOString() })
    await db.seasons.delete(id)
  })
}

/** All seasons, youngest first; undefined while loading. Re-renders on change. */
export function useSeasons(): Season[] | undefined {
  return useLiveQuery(listSeasons)
}
