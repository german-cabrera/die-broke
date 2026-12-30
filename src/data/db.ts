import { Dexie, type Table } from 'dexie'

import type {
  Account,
  Contribution,
  Experience,
  Income,
  Profile,
  Season,
  Spending,
} from './schemas'

/** Owner of every record until there are user accounts (milestone 6). */
export const LOCAL_USER_ID = 'local'

/**
 * The browser database (IndexedDB, through Dexie). Only this folder may
 * import it; screens use the hooks and functions exported from src/data.
 * Tables are keyed by the app-generated `id` string.
 */
export const db = new Dexie('die-broke') as Dexie & {
  experiences: Table<Experience, string>
  profiles: Table<Profile, string>
  accounts: Table<Account, string>
  incomes: Table<Income, string>
  spending: Table<Spending, string>
  contributions: Table<Contribution, string>
  seasons: Table<Season, string>
}

// Each schema change gets a new version below the last one. Never edit a
// released version, or existing browsers can't upgrade their data. A new
// version only lists the tables it adds or changes.
db.version(1).stores({
  experiences: 'id, userId',
})
db.version(2).stores({
  profiles: 'id, userId',
  accounts: 'id, userId',
  incomes: 'id, userId',
  spending: 'id, userId',
})
// Contributions are looked up by account and income, to delete them along
// with what they depend on.
db.version(3).stores({
  contributions: 'id, userId, accountId, incomeId',
})
// Savings first: the profile gains a retirement age and retirement
// spending, and loses the leftover account choice. Income and fixed savings
// that ended the year before the new retirement age now end "at
// retirement", so they follow it when it changes. No indexes change.
db.version(4)
  .stores({})
  .upgrade(async (tx) => {
    const profiles = tx.table<UpgradingProfile, string>('profiles')
    const incomes = tx.table<UpgradingRange, string>('incomes')
    const contributions = tx.table<UpgradingRange & { kind: string }, string>('contributions')
    for (const profile of await profiles.toArray()) {
      const theirIncomes = await incomes.where('userId').equals(profile.userId).toArray()
      const retirementAge = retirementAgeFrom(
        profile.endAge,
        theirIncomes.map((income) => income.endAge),
      )
      await profiles
        .where('id')
        .equals(profile.id)
        .modify((stored) => {
          stored.retirementAge = retirementAge
          stored.retirementSpendingCents = null
          delete stored.leftoverAccountId
        })
      const endsAtRetirement = (range: UpgradingRange) => range.endAge === retirementAge - 1
      await incomes
        .where('userId')
        .equals(profile.userId)
        .filter(endsAtRetirement)
        .modify({ endAge: null })
      await contributions
        .where('userId')
        .equals(profile.userId)
        .filter((contribution) => contribution.kind === 'fixed' && endsAtRetirement(contribution))
        .modify({ endAge: null })
    }
  })

/** A version 3 profile, as the version 4 upgrade reads and fills it. */
interface UpgradingProfile {
  id: string
  userId: string
  endAge: number
  leftoverAccountId?: string
  retirementAge?: number
  retirementSpendingCents?: number | null
}

/** An income or contribution, as the version 4 upgrade reads it. */
interface UpgradingRange {
  id: string
  userId: string
  endAge?: number | null
}

/**
 * The retirement age the version 4 upgrade gives an existing plan: the year
 * after the last income that ends before the plan does, or 65 (never past
 * the plan's end) when none does.
 */
export function retirementAgeFrom(
  planEndAge: number,
  incomeEndAges: (number | null | undefined)[],
): number {
  const ended = incomeEndAges.filter(
    (endAge): endAge is number => typeof endAge === 'number' && endAge < planEndAge,
  )
  return ended.length > 0 ? Math.max(...ended) + 1 : Math.min(65, planEndAge)
}

// Version 5: returns are entered before inflation, the way they're quoted,
// and the plan has an inflation rate. Plans get 3% inflation, and each saved
// return, which was after inflation, becomes the same return before it, so
// projections don't change. Incomes get a blank raise, which keeps up with
// inflation as incomes did before. No indexes change.
export const UPGRADE_INFLATION_RATE = 0.03
db.version(5)
  .stores({})
  .upgrade(async (tx) => {
    await tx
      .table<{ inflationRate?: number }, string>('profiles')
      .toCollection()
      .modify({ inflationRate: UPGRADE_INFLATION_RATE })
    await tx
      .table<{ expectedReturn: number }, string>('accounts')
      .toCollection()
      .modify((account) => {
        account.expectedReturn = returnBeforeInflation(account.expectedReturn)
      })
    await tx
      .table<{ raiseRate?: number | null }, string>('incomes')
      .toCollection()
      .modify({ raiseRate: null })
  })

/**
 * The return before inflation that the version 5 upgrade gives a saved
 * return after inflation: 5% becomes 8.15% at 3% inflation. Rounded to
 * clear floating-point noise; 8 decimals keeps every return typed as a
 * percent with up to 2 decimals exact.
 */
export function returnBeforeInflation(returnAfterInflation: number): number {
  const before = (1 + returnAfterInflation) * (1 + UPGRADE_INFLATION_RATE) - 1
  return Math.round(before * 1e8) / 1e8
}

// Version 6: seasons, and experiences with the book's fields. Experiences
// can be looked up by season, to move them to someday when it's deleted.
// An experience's target age becomes its one age; one without an age is
// for someday. Both count in the projection as before. Profiles get
// high-energy years ending at 60, as new ones do.
const UPGRADE_HIGH_ENERGY_END_AGE = 60
db.version(6)
  .stores({ seasons: 'id, userId', experiences: 'id, userId, seasonId' })
  .upgrade(async (tx) => {
    await tx
      .table<{ highEnergyEndAge?: number }, string>('profiles')
      .toCollection()
      .modify({ highEnergyEndAge: UPGRADE_HIGH_ENERGY_END_AGE })
    await tx
      .table<UpgradingExperience, string>('experiences')
      .toCollection()
      .modify((experience) => {
        const age = experience.targetAge ?? null
        delete experience.targetAge
        Object.assign(experience, {
          recurrence: 'once',
          seasonId: null,
          startAge: age,
          endAge: age,
          intensity: 2,
          people: '',
          priority: 'want',
          status: age === null ? 'idea' : 'planned',
          rating: null,
        })
      })
  })

/** A version 5 experience, as the version 6 upgrade reads it. */
interface UpgradingExperience {
  id: string
  targetAge?: number | null
}
