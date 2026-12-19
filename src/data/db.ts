import { Dexie, type EntityTable } from 'dexie'

import type { Experience } from './types'

/** Owner of every record until there are user accounts (milestone 7). */
export const LOCAL_USER_ID = 'local'

/**
 * The browser database (IndexedDB, through Dexie). Only this folder may
 * import it; screens use the hooks and functions exported from src/data.
 */
export const db = new Dexie('die-broke') as Dexie & {
  experiences: EntityTable<Experience, 'id'>
}

// Each schema change gets a new version below this one; never edit a
// released version, or existing browsers can't upgrade their data.
db.version(1).stores({
  experiences: 'id, userId',
})
