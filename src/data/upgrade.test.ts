import 'fake-indexeddb/auto'
import { Dexie } from 'dexie'
import { expect, it } from 'vitest'

it('upgrades a version 1 database to the current version without losing experiences', async () => {
  // A browser that last ran milestone 1: only the experiences table.
  const v1 = new Dexie('die-broke')
  v1.version(1).stores({ experiences: 'id, userId' })
  const now = new Date().toISOString()
  const experience = {
    id: crypto.randomUUID(),
    userId: 'local',
    title: 'Japan',
    costCents: 600_000,
    targetAge: 35,
    createdAt: now,
    updatedAt: now,
  }
  await v1.table('experiences').add(experience)
  v1.close()

  // Opening the current database upgrades it in place.
  const { db } = await import('./db')
  await db.open()

  expect(db.verno).toBe(3)
  expect(await db.experiences.toArray()).toEqual([experience])
  expect(await db.accounts.count()).toBe(0)
  expect(await db.contributions.count()).toBe(0)
})
