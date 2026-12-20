import type { Table } from 'dexie'
import type { z } from 'zod'

import { db, LOCAL_USER_ID } from './db'

/** The fields the data layer adds to every record. */
interface Stored {
  id: string
  userId: string
  createdAt: string
  updatedAt: string
}

/**
 * Create, update, list and delete for one table, checking every write
 * against the input schema so bad data never reaches the database.
 */
export function repository<Input extends object>(
  table: Table<NoInfer<Input> & Stored, string>,
  inputSchema: z.ZodType<Input>,
) {
  return {
    /** The current user's records, oldest first. */
    list: (): Promise<(Input & Stored)[]> =>
      table.where('userId').equals(LOCAL_USER_ID).sortBy('createdAt'),

    /** Creates a record, or updates it when an id is given. Returns its id. */
    save: async (input: Input, id?: string): Promise<string> => {
      const data = inputSchema.parse(input)
      const now = new Date().toISOString()
      if (id) {
        await db.transaction('rw', table, async () => {
          const existing = await table.get(id)
          if (!existing) throw new Error(`No record with id ${id}`)
          await table.put({ ...existing, ...data, updatedAt: now })
        })
        return id
      }
      const record = {
        ...data,
        id: crypto.randomUUID(),
        userId: LOCAL_USER_ID,
        createdAt: now,
        updatedAt: now,
      }
      await table.add(record)
      return record.id
    },

    remove: async (id: string): Promise<void> => {
      await table.delete(id)
    },
  }
}
