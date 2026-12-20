import 'fake-indexeddb/auto'
import { Dexie } from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Each test builds an old database, then imports a fresh copy of ./db,
// whose open() upgrades it in place.
beforeEach(async () => {
  vi.resetModules()
  await Dexie.delete('die-broke')
})

afterEach(async () => {
  const { db } = await import('./db')
  db.close()
})

const now = new Date().toISOString()
const stamps = { userId: 'local', createdAt: now, updatedAt: now }

it('upgrades a version 1 database to the current version without losing experiences', async () => {
  // A browser that last ran milestone 1: only the experiences table.
  const v1 = new Dexie('die-broke')
  v1.version(1).stores({ experiences: 'id, userId' })
  const experience = {
    ...stamps,
    id: crypto.randomUUID(),
    title: 'Japan',
    costCents: 600_000,
    targetAge: 35,
  }
  await v1.table('experiences').add(experience)
  v1.close()

  const { db } = await import('./db')
  await db.open()

  expect(db.verno).toBe(4)
  expect(await db.experiences.toArray()).toEqual([experience])
  expect(await db.accounts.count()).toBe(0)
  expect(await db.contributions.count()).toBe(0)
})

describe('upgrading a version 3 plan', () => {
  async function openWith(records: {
    profile: { endAge: number; leftoverAccountId?: string }
    incomes: { id: string; endAge: number }[]
    contributions?: object[]
  }) {
    const v3 = new Dexie('die-broke')
    v3.version(1).stores({ experiences: 'id, userId' })
    v3.version(2).stores({
      profiles: 'id, userId',
      accounts: 'id, userId',
      incomes: 'id, userId',
      spending: 'id, userId',
    })
    v3.version(3).stores({ contributions: 'id, userId, accountId, incomeId' })
    await v3.table('profiles').add({
      ...stamps,
      id: 'p',
      birthDate: '1991-06-15',
      floorCents: 0,
      targetEndingCents: 0,
      taxRate: 0.22,
      ...records.profile,
    })
    await v3.table('incomes').bulkAdd(
      records.incomes.map((income) => ({
        ...stamps,
        name: income.id,
        yearlyCents: 1,
        startAge: 35,
        ...income,
      })),
    )
    await v3.table('contributions').bulkAdd(records.contributions ?? [])
    v3.close()

    const { db } = await import('./db')
    await db.open()
    return db
  }

  it('retires the year after the last income ending before the plan, keeping the projection', async () => {
    const fixed = { ...stamps, accountId: 'a', kind: 'fixed', yearlyCents: 1, startAge: 35 }
    const db = await openWith({
      profile: { endAge: 90, leftoverAccountId: 'cash' },
      incomes: [
        { id: 'salary', endAge: 55 },
        { id: 'bonus', endAge: 40 },
        { id: 'social-security', endAge: 90 },
      ],
      contributions: [
        { ...fixed, id: 'roth', endAge: 55 },
        { ...fixed, id: 'brokerage', endAge: 60 },
        {
          ...stamps,
          id: 'k401',
          accountId: 'a',
          kind: 'percentOfIncome',
          incomeId: 'salary',
          percent: 0.1,
          employerPercent: 0,
        },
      ],
    })

    const profile = await db.profiles.get('p')
    expect(profile).toMatchObject({ retirementAge: 56, retirementSpendingCents: null })
    expect(profile).not.toHaveProperty('leftoverAccountId')
    // What ended at 55 now ends at retirement (still 55); the rest keep their ages.
    const endAges = async (table: 'incomes' | 'contributions') =>
      Object.fromEntries(
        (await db[table].toArray()).map((r) => [r.id, 'endAge' in r ? r.endAge : 'none']),
      )
    expect(await endAges('incomes')).toEqual({ salary: null, bonus: 40, 'social-security': 90 })
    expect(await endAges('contributions')).toEqual({ roth: null, brokerage: 60, k401: 'none' })
  })

  it('retires at 65 when every income runs to the end of the plan', async () => {
    const db = await openWith({ profile: { endAge: 90 }, incomes: [{ id: 'pension', endAge: 90 }] })

    expect(await db.profiles.get('p')).toMatchObject({ retirementAge: 65 })
    expect(await db.incomes.get('pension')).toMatchObject({ endAge: 90 })
  })
})

describe('retirementAgeFrom', () => {
  it('is the year after the last income ending before the plan, else 65 within the plan', async () => {
    const { retirementAgeFrom } = await import('./db')

    expect(retirementAgeFrom(90, [55, 40, 90])).toBe(56)
    expect(retirementAgeFrom(90, [90, null])).toBe(65)
    expect(retirementAgeFrom(90, [])).toBe(65)
    expect(retirementAgeFrom(60, [])).toBe(60)
  })
})
