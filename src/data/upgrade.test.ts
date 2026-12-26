import 'fake-indexeddb/auto'
import { Dexie } from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { runProjection } from '@/engine'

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

  expect(db.verno).toBe(5)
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

describe('upgrading a version 4 plan', () => {
  const profile = {
    ...stamps,
    id: 'p',
    birthDate: '1991-06-15',
    endAge: 90,
    retirementAge: 60,
    retirementSpendingCents: null,
    floorCents: 0,
    targetEndingCents: 0,
    taxRate: 0.22,
  }
  const account = { ...stamps, name: 'Account', balanceCents: 10_000_000 }
  const accounts = [
    { ...account, id: 'stocks', type: 'taxable', expectedReturn: 0.05 },
    { ...account, id: 'checking', type: 'cash', expectedReturn: 0 },
    { ...account, id: 'k401', type: '401k', expectedReturn: 0.0725 },
  ]
  const incomes = [
    { ...stamps, id: 'salary', name: 'Salary', yearlyCents: 9_000_000, startAge: 30, endAge: null },
  ]

  async function openV4Plan() {
    const v4 = new Dexie('die-broke')
    v4.version(1).stores({ experiences: 'id, userId' })
    v4.version(2).stores({
      profiles: 'id, userId',
      accounts: 'id, userId',
      incomes: 'id, userId',
      spending: 'id, userId',
    })
    v4.version(3).stores({ contributions: 'id, userId, accountId, incomeId' })
    v4.version(4).stores({})
    await v4.table('profiles').add(profile)
    await v4.table('accounts').bulkAdd(accounts)
    await v4.table('incomes').bulkAdd(incomes)
    v4.close()

    const { db } = await import('./db')
    await db.open()
    return db
  }

  it('adds 3% inflation, restates returns before it, and leaves raises blank', async () => {
    const db = await openV4Plan()

    expect(await db.profiles.get('p')).toMatchObject({ inflationRate: 0.03 })
    expect(
      Object.fromEntries((await db.accounts.toArray()).map((a) => [a.id, a.expectedReturn])),
    ).toEqual({ stocks: 0.0815, checking: 0.03, k401: 0.104675 })
    expect(await db.incomes.get('salary')).toMatchObject({ raiseRate: null })
  })

  it('keeps the projection the same', async () => {
    await openV4Plan()
    const { buildPlan, loadPlanRecords } = await import('./plan')
    const today = new Date('2026-12-26')
    // What version 4 projected: returns after inflation, as given.
    const before = buildPlan(
      {
        profile: { ...profile, inflationRate: 0 },
        accounts: accounts.map((a) => ({ ...a, type: a.type as 'cash' | 'taxable' | '401k' })),
        incomes: incomes.map((income) => ({ ...income, raiseRate: null })),
        contributions: [],
        spending: [],
        experiences: [],
      },
      today,
    )
    const after = buildPlan(await loadPlanRecords(), today)
    if (!before || !after) throw new Error('Expected both plans')

    const endCents = (plan: typeof before) => runProjection(plan).rows.map((row) => row.endCents)
    expect(endCents(after)).toEqual(endCents(before))
  })
})

describe('returnBeforeInflation', () => {
  it('restates a return after 3% inflation as the same return before it', async () => {
    const { returnBeforeInflation } = await import('./db')

    expect(returnBeforeInflation(0.05)).toBe(0.0815)
    expect(returnBeforeInflation(0)).toBe(0.03)
    expect(returnBeforeInflation(-0.03)).toBe(-0.0009)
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
