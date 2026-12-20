import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'

import { deleteAccount, listAccounts, saveAccount } from './accounts'
import { listContributions, saveContribution } from './contributions'
import { db, LOCAL_USER_ID } from './db'
import { listExperiences, saveExperience } from './experiences'
import { deleteIncome, listIncomes, saveIncome } from './incomes'
import { getProfile, saveProfile, setLeftoverAccount } from './profile'
import type { AccountInput, ProfileInput } from './schemas'
import { listSpending, saveSpending } from './spending'

const account: AccountInput = {
  name: 'Brokerage',
  type: 'taxable',
  balanceCents: 10_000_000,
  expectedReturn: 0.05,
}

const profile: ProfileInput = {
  birthDate: '1991-06-15',
  endAge: 95,
  floorCents: 0,
  targetEndingCents: 0,
  taxRate: 0.22,
}

/** Lets the clock move on, so timestamps differ. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
})

describe('saving records', () => {
  it('adds a UUID, the user and timestamps', async () => {
    const id = await saveAccount(account)
    const [saved] = await listAccounts()

    expect(saved).toMatchObject({ ...account, id, userId: LOCAL_USER_ID })
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(saved.createdAt).toBe(saved.updatedAt)
  })

  it('updates a record in place when given its id', async () => {
    const id = await saveAccount(account)
    const [before] = await listAccounts()
    await tick()
    await saveAccount({ ...account, balanceCents: 12_000_000 }, id)
    const after = await listAccounts()

    expect(after).toHaveLength(1)
    expect(after[0]).toMatchObject({ id, balanceCents: 12_000_000, createdAt: before.createdAt })
    expect(after[0].updatedAt > before.updatedAt).toBe(true)
  })

  it('refuses to update a record that does not exist', async () => {
    await expect(saveAccount(account, crypto.randomUUID())).rejects.toThrow('No record with id')
  })

  it('deletes a record', async () => {
    const id = await saveAccount(account)
    await deleteAccount(id)

    expect(await listAccounts()).toEqual([])
  })

  it('lists records oldest first', async () => {
    await saveAccount({ ...account, name: 'First' })
    await tick()
    await saveAccount({ ...account, name: 'Second' })

    expect((await listAccounts()).map((a) => a.name)).toEqual(['First', 'Second'])
  })

  it('saves every kind of list record', async () => {
    await saveIncome({ name: 'Salary', yearlyCents: 9_000_000, startAge: 35, endAge: 55 })
    await saveSpending({
      name: 'Rent',
      kind: 'survival',
      yearlyCents: 2_400_000,
      startAge: 35,
      endAge: 95,
    })
    await saveExperience({ title: 'Japan', costCents: 600_000, targetAge: 36 })

    expect(await listIncomes()).toHaveLength(1)
    expect(await listSpending()).toHaveLength(1)
    expect(await listExperiences()).toHaveLength(1)
  })
})

describe('validation', () => {
  it('rejects invalid input without writing anything', async () => {
    await expect(saveAccount({ ...account, name: '   ' })).rejects.toThrow()
    await expect(saveAccount({ ...account, balanceCents: -1 })).rejects.toThrow()
    await expect(saveAccount({ ...account, balanceCents: 10.5 })).rejects.toThrow()

    expect(await listAccounts()).toEqual([])
  })

  it('requires the start age to be at or before the end age', async () => {
    const income = { name: 'Salary', yearlyCents: 9_000_000, startAge: 50, endAge: 40 }

    await expect(saveIncome(income)).rejects.toThrow('Start age must be at or before end age')
  })

  it('trims names', async () => {
    await saveSpending({
      name: '  Rent  ',
      kind: 'survival',
      yearlyCents: 2_400_000,
      startAge: 35,
      endAge: 95,
    })

    expect((await listSpending())[0].name).toBe('Rent')
  })
})

describe('profile', () => {
  it('keeps a single profile and updates it on later saves', async () => {
    const first = await saveProfile(profile)
    const second = await saveProfile({ ...profile, endAge: 90 })

    expect(second).toBe(first)
    expect(await db.profiles.count()).toBe(1)
    expect(await getProfile()).toMatchObject({ endAge: 90 })
  })

  it('rejects a birth date that is not YYYY-MM-DD', async () => {
    await expect(saveProfile({ ...profile, birthDate: '06/15/1991' })).rejects.toThrow()
  })
})

describe('contributions', () => {
  async function setUp() {
    const k401 = await saveAccount({ ...account, name: '401k', type: '401k' })
    const roth = await saveAccount({ ...account, name: 'Roth', type: 'roth' })
    const salary = await saveIncome({
      name: 'Salary',
      yearlyCents: 9_000_000,
      startAge: 35,
      endAge: 55,
    })
    await saveContribution({
      accountId: k401,
      kind: 'percentOfIncome',
      incomeId: salary,
      percent: 0.1,
      employerPercent: 0.04,
    })
    await saveContribution({
      accountId: roth,
      kind: 'fixed',
      yearlyCents: 650_000,
      startAge: 35,
      endAge: 50,
    })
    return { k401, roth, salary }
  }

  it('saves both kinds', async () => {
    await setUp()

    // Saved in the same millisecond, so compare without relying on order.
    expect((await listContributions()).map((c) => c.kind).sort()).toEqual([
      'fixed',
      'percentOfIncome',
    ])
  })

  it('rejects a share over 100% and ages out of order', async () => {
    const base = {
      accountId: 'a',
      kind: 'percentOfIncome',
      incomeId: 'i',
      employerPercent: 0,
    } as const

    await expect(saveContribution({ ...base, percent: 1.5 })).rejects.toThrow()
    await expect(
      saveContribution({ accountId: 'a', kind: 'fixed', yearlyCents: 1, startAge: 50, endAge: 40 }),
    ).rejects.toThrow('Start age must be at or before end age')
  })

  it('are deleted with the account they go into', async () => {
    const { k401 } = await setUp()
    await deleteAccount(k401)

    expect((await listContributions()).map((c) => c.kind)).toEqual(['fixed'])
  })

  it('are deleted with the income they come from', async () => {
    const { salary } = await setUp()
    await deleteIncome(salary)

    expect((await listContributions()).map((c) => c.kind)).toEqual(['fixed'])
    expect(await listIncomes()).toEqual([])
  })
})

describe('leftover account', () => {
  it('is set and cleared on the profile', async () => {
    await saveProfile(profile)
    const savings = await saveAccount({ ...account, type: 'cash' })

    await setLeftoverAccount(savings)
    expect((await getProfile())?.leftoverAccountId).toBe(savings)

    await setLeftoverAccount(null)
    expect((await getProfile())?.leftoverAccountId).toBeUndefined()
  })

  it('survives saving the profile form', async () => {
    await saveProfile(profile)
    const savings = await saveAccount({ ...account, type: 'cash' })
    await setLeftoverAccount(savings)
    await saveProfile({ ...profile, endAge: 90 })

    expect(await getProfile()).toMatchObject({ endAge: 90, leftoverAccountId: savings })
  })

  it('is cleared when its account is deleted', async () => {
    await saveProfile(profile)
    const savings = await saveAccount({ ...account, type: 'cash' })
    await setLeftoverAccount(savings)
    await deleteAccount(savings)

    expect((await getProfile())?.leftoverAccountId).toBeUndefined()
  })

  it('needs a profile and an existing account', async () => {
    await expect(setLeftoverAccount(null)).rejects.toThrow('Save About you first')
    await saveProfile(profile)
    await expect(setLeftoverAccount(crypto.randomUUID())).rejects.toThrow('No account with id')
  })
})
