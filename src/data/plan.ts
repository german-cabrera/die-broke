import { useLiveQuery } from 'dexie-react-hooks'

import type { Plan } from '@/engine'

import { listAccounts } from './accounts'
import { listContributions } from './contributions'
import { db } from './db'
import { experienceYears, listExperiences } from './experiences'
import { listIncomes } from './incomes'
import { getProfile } from './profile'
import type {
  Account,
  Contribution,
  Experience,
  Income,
  Profile,
  Season,
  Spending,
} from './schemas'
import { listSeasons } from './seasons'
import { listSpending } from './spending'

/** Everything a plan is built from, read at one moment. */
export interface PlanRecords {
  profile: Profile | null
  accounts: Account[]
  contributions: Contribution[]
  incomes: Income[]
  spending: Spending[]
  experiences: Experience[]
  seasons: Season[]
}

/** Reads every plan table in one transaction, so the snapshot is consistent. */
export function loadPlanRecords(): Promise<PlanRecords> {
  return db.transaction(
    'r',
    [
      db.profiles,
      db.accounts,
      db.contributions,
      db.incomes,
      db.spending,
      db.experiences,
      db.seasons,
    ],
    async () => ({
      profile: (await getProfile()) ?? null,
      accounts: await listAccounts(),
      contributions: await listContributions(),
      incomes: await listIncomes(),
      spending: await listSpending(),
      experiences: await listExperiences(),
      seasons: await listSeasons(),
    }),
  )
}

/**
 * Your age in whole years on `today`, from a YYYY-MM-DD birth date. A
 * February 29 birthday counts from March 1 in other years.
 */
export function ageOn(birthDate: string, today: Date): number {
  const [year, month, day] = birthDate.split('-').map(Number)
  const hadBirthday =
    today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day)
  return today.getFullYear() - year - (hadBirthday ? 0 : 1)
}

/**
 * Turns saved records into the engine's input. Returns null until there's a
 * profile, or if its end age is before your current age. Experiences are
 * placed by experienceYears; those for someday, or done, are left out.
 */
export function buildPlan(records: PlanRecords, today: Date): Plan | null {
  const { profile } = records
  if (!profile) return null
  const startAge = ageOn(profile.birthDate, today)
  if (profile.endAge < startAge) return null

  // Only the fields the engine reads, so stored names and timestamps stay here.
  const yearly = <End extends number | null>(item: {
    id: string
    yearlyCents: number
    startAge: number
    endAge: End
  }) => ({
    id: item.id,
    yearlyCents: item.yearlyCents,
    startAge: item.startAge,
    endAge: item.endAge,
  })
  return {
    startAge,
    endAge: profile.endAge,
    retirementAge: profile.retirementAge,
    retirementSpendingCents: profile.retirementSpendingCents,
    floorCents: profile.floorCents,
    targetEndingCents: profile.targetEndingCents,
    taxRate: profile.taxRate,
    inflationRate: profile.inflationRate,
    accounts: records.accounts.map(({ id, type, balanceCents, expectedReturn }) => ({
      id,
      type,
      balanceCents,
      expectedReturn,
    })),
    contributions: records.contributions.map((c) =>
      c.kind === 'fixed'
        ? {
            id: c.id,
            accountId: c.accountId,
            kind: c.kind,
            yearlyCents: c.yearlyCents,
            startAge: c.startAge,
            endAge: c.endAge,
          }
        : {
            id: c.id,
            accountId: c.accountId,
            kind: c.kind,
            incomeId: c.incomeId,
            percent: c.percent,
            employerPercent: c.employerPercent,
          },
    ),
    incomes: records.incomes.map((income) => ({ ...yearly(income), raiseRate: income.raiseRate })),
    spending: records.spending.map(yearly),
    experiences: records.experiences.flatMap((e) => {
      const years = experienceYears(e, records.seasons)
      return years ? [{ id: e.id, yearlyCents: e.costCents, ...years }] : []
    }),
  }
}

/**
 * The engine plan for your saved data: undefined while loading, null until
 * there's a usable profile. Re-renders whenever any plan table changes.
 * Today's date is read inside the query, not during render, so rendering
 * stays pure; your age updates on the next change or reload.
 */
export function usePlan(): Plan | null | undefined {
  return useLiveQuery(async () => buildPlan(await loadPlanRecords(), new Date()))
}
