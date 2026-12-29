import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'

import { deleteAccount, listAccounts, saveAccount } from './accounts'
import { listContributions, saveContribution } from './contributions'
import { db, LOCAL_USER_ID } from './db'
import { deleteExperience, listExperiences, saveExperience } from './experiences'
import { deleteIncome, listIncomes, saveIncome } from './incomes'
import { getProfile, saveProfile, saveRetirement } from './profile'
import type { AboutYouInput, AccountInput, ExperienceInput, SeasonInput } from './schemas'
import { addSeasons, deleteSeason, listSeasons, saveSeason } from './seasons'
import { listSpending, saveSpending } from './spending'

const account: AccountInput = {
  name: 'Brokerage',
  type: 'taxable',
  balanceCents: 10_000_000,
  expectedReturn: 0.05,
}

const profile: AboutYouInput = {
  birthDate: '1991-06-15',
  endAge: 95,
  floorCents: 0,
  targetEndingCents: 0,
  taxRate: 0.22,
  inflationRate: 0.03,
}

const trip: ExperienceInput = {
  title: 'Japan',
  costCents: 600_000,
  recurrence: 'once',
  seasonId: null,
  startAge: 36,
  endAge: 36,
  intensity: 2,
  people: '',
  priority: 'want',
  status: 'planned',
  rating: null,
}

const early30s: SeasonInput = { name: 'Early 30s', startAge: 30, endAge: 34 }
const late30s: SeasonInput = { name: 'Late 30s', startAge: 35, endAge: 39 }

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
    await saveIncome({
      name: 'Salary',
      yearlyCents: 9_000_000,
      startAge: 35,
      endAge: 55,
      raiseRate: null,
    })
    await saveSpending({
      name: 'Rent',
      kind: 'survival',
      yearlyCents: 2_400_000,
      startAge: 35,
      endAge: 95,
    })
    await saveExperience(trip)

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

  it('keeps raises and inflation within range', async () => {
    const salary = { name: 'Salary', yearlyCents: 1, startAge: 35, endAge: null }

    await expect(saveIncome({ ...salary, raiseRate: 0.6 })).rejects.toThrow()
    await expect(saveProfile({ ...profile, inflationRate: 0.25 })).rejects.toThrow()
    expect(await listIncomes()).toEqual([])

    await saveIncome({ ...salary, raiseRate: 0.05 })
    await tick()
    await saveIncome({ ...salary, raiseRate: null })
    expect((await listIncomes()).map((income) => income.raiseRate)).toEqual([0.05, null])
  })

  it('requires the start age to be at or before the end age', async () => {
    const income = {
      name: 'Salary',
      yearlyCents: 9_000_000,
      startAge: 50,
      endAge: 40,
      raiseRate: null,
    }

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

  it('starts retiring at 65 with spending left blank, or when a shorter plan ends', async () => {
    await saveProfile(profile)
    expect(await getProfile()).toMatchObject({ retirementAge: 65, retirementSpendingCents: null })

    await db.profiles.clear()
    await saveProfile({ ...profile, endAge: 60 })
    expect(await getProfile()).toMatchObject({ retirementAge: 60 })
  })

  it('saves About you and Retirement without overwriting each other', async () => {
    await saveProfile(profile)
    await saveRetirement({ retirementAge: 55, retirementSpendingCents: 5_000_000 })
    await saveProfile({ ...profile, endAge: 90 })

    expect(await getProfile()).toMatchObject({
      endAge: 90,
      retirementAge: 55,
      retirementSpendingCents: 5_000_000,
    })

    await saveRetirement({ retirementAge: 60, retirementSpendingCents: null })
    expect(await getProfile()).toMatchObject({ endAge: 90, retirementSpendingCents: null })
  })

  it('keeps retirement within the plan, whichever card saves', async () => {
    await saveProfile(profile)
    await expect(
      saveRetirement({ retirementAge: 96, retirementSpendingCents: null }),
    ).rejects.toThrow('Retire at or before the end of your plan')

    await saveRetirement({ retirementAge: 70, retirementSpendingCents: null })
    await expect(saveProfile({ ...profile, endAge: 65 })).rejects.toThrow(
      'Retire at or before the end of your plan',
    )
  })

  it('ends high-energy years at 60 to start, and keeps them on later saves', async () => {
    await saveProfile(profile)
    expect(await getProfile()).toMatchObject({ highEnergyEndAge: 60 })

    await db.profiles.toCollection().modify({ highEnergyEndAge: 55 })
    await saveProfile({ ...profile, endAge: 90 })
    await saveRetirement({ retirementAge: 60, retirementSpendingCents: null })
    expect(await getProfile()).toMatchObject({ highEnergyEndAge: 55 })
  })

  it('needs About you before Retirement', async () => {
    await expect(
      saveRetirement({ retirementAge: 60, retirementSpendingCents: null }),
    ).rejects.toThrow('Save About you first')
  })

  it('rejects a birth date that is not YYYY-MM-DD', async () => {
    await expect(saveProfile({ ...profile, birthDate: '06/15/1991' })).rejects.toThrow()
  })
})

describe('seasons', () => {
  it('lists seasons youngest first', async () => {
    await saveSeason(late30s)
    await saveSeason(early30s)

    expect((await listSeasons()).map((s) => s.name)).toEqual(['Early 30s', 'Late 30s'])
  })

  it('refuses a season that overlaps another, but not itself', async () => {
    const id = await saveSeason(early30s)

    await expect(saveSeason({ ...late30s, startAge: 34 })).rejects.toThrow(
      'It overlaps Early 30s (30 to 34)',
    )
    await saveSeason({ ...early30s, endAge: 33 }, id)
    expect(await listSeasons()).toMatchObject([{ startAge: 30, endAge: 33 }])
  })

  it('adds several seasons, all or none', async () => {
    await expect(addSeasons([early30s, { ...late30s, startAge: 32 }])).rejects.toThrow()
    expect(await listSeasons()).toEqual([])

    await addSeasons([early30s, late30s])
    expect(await listSeasons()).toHaveLength(2)
  })

  it('moves its experiences to someday when deleted', async () => {
    const seasonId = await saveSeason(early30s)
    const other = await saveSeason(late30s)
    await saveExperience({ ...trip, startAge: null, endAge: null, seasonId })
    await tick()
    await saveExperience({ ...trip, startAge: null, endAge: null, seasonId: other })

    await deleteSeason(seasonId)

    expect(await listSeasons()).toMatchObject([{ id: other }])
    expect((await listExperiences()).map((e) => e.seasonId)).toEqual([null, other])
  })
})

describe('experiences', () => {
  it('saves one in a season, at ages, or for someday', async () => {
    const seasonId = await saveSeason(early30s)
    await saveExperience({ ...trip, startAge: null, endAge: null, seasonId })
    await tick()
    await saveExperience({ ...trip, recurrence: 'yearly', startAge: 40, endAge: 49 })
    const someday = await saveExperience({ ...trip, startAge: null, endAge: null })
    await deleteExperience(someday)

    expect(
      (await listExperiences()).map(({ seasonId, startAge, endAge }) => ({
        seasonId,
        startAge,
        endAge,
      })),
    ).toEqual([
      { seasonId, startAge: null, endAge: null },
      { seasonId: null, startAge: 40, endAge: 49 },
    ])
  })

  it('checks when it happens', async () => {
    const seasonId = await saveSeason(early30s)

    await expect(saveExperience({ ...trip, seasonId })).rejects.toThrow(
      'Pick a season or ages, not both',
    )
    await expect(saveExperience({ ...trip, endAge: null })).rejects.toThrow(
      'Give both ages, or neither',
    )
    await expect(saveExperience({ ...trip, endAge: 40 })).rejects.toThrow(
      'A one-off happens at one age',
    )
    await expect(
      saveExperience({ ...trip, recurrence: 'yearly', startAge: 40, endAge: 39 }),
    ).rejects.toThrow('Start age must be at or before end age')
    await expect(
      saveExperience({ ...trip, startAge: null, endAge: null, seasonId: crypto.randomUUID() }),
    ).rejects.toThrow('That season no longer exists')
    expect(await listExperiences()).toEqual([])
  })

  it('takes a rating only once done, and keeps intensity and rating from 1 to 5', async () => {
    await expect(saveExperience({ ...trip, rating: 4 })).rejects.toThrow("Rate it once it's done")
    await expect(saveExperience({ ...trip, intensity: 6 })).rejects.toThrow()
    await expect(saveExperience({ ...trip, status: 'done', rating: 0 })).rejects.toThrow()

    await saveExperience({ ...trip, status: 'done', rating: 5, people: '  Ana  ' })
    expect(await listExperiences()).toMatchObject([{ rating: 5, people: 'Ana' }])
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
      raiseRate: null,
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

  it('can end at retirement, like income', async () => {
    await saveIncome({
      name: 'Salary',
      yearlyCents: 9_000_000,
      startAge: 35,
      endAge: null,
      raiseRate: null,
    })
    await saveContribution({
      accountId: 'a',
      kind: 'fixed',
      yearlyCents: 600_000,
      startAge: 35,
      endAge: null,
    })

    expect((await listIncomes())[0].endAge).toBeNull()
    expect((await listContributions())[0]).toMatchObject({ kind: 'fixed', endAge: null })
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
