import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'

import { saveAccount } from './accounts'
import { db } from './db'
import { saveExperience } from './experiences'
import { ageOn, buildPlan, loadPlanRecords, type PlanRecords } from './plan'
import { saveProfile } from './profile'
import type { Profile } from './schemas'

const stamps = {
  userId: 'local',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

const profile: Profile = {
  ...stamps,
  id: 'profile',
  birthDate: '1991-06-15',
  endAge: 95,
  retirementAge: 56,
  retirementSpendingCents: null,
  floorCents: 1_000_000,
  targetEndingCents: 0,
  taxRate: 0.22,
  inflationRate: 0.03,
}

const records: PlanRecords = {
  profile,
  accounts: [
    {
      ...stamps,
      id: 'a1',
      name: '401k',
      type: '401k',
      balanceCents: 20_000_000,
      expectedReturn: 0.05,
    },
  ],
  contributions: [
    {
      ...stamps,
      id: 'c1',
      accountId: 'a1',
      kind: 'percentOfIncome',
      incomeId: 'i1',
      percent: 0.1,
      employerPercent: 0.04,
    },
    {
      ...stamps,
      id: 'c2',
      accountId: 'a1',
      kind: 'fixed',
      yearlyCents: 100_000,
      startAge: 40,
      endAge: null,
    },
  ],
  incomes: [
    {
      ...stamps,
      id: 'i1',
      name: 'Salary',
      yearlyCents: 9_000_000,
      startAge: 35,
      endAge: null,
      raiseRate: 0.04,
    },
    {
      ...stamps,
      id: 'i2',
      name: 'Pension',
      yearlyCents: 2_000_000,
      startAge: 65,
      endAge: 95,
      raiseRate: null,
    },
  ],
  spending: [
    {
      ...stamps,
      id: 's1',
      name: 'Rent',
      kind: 'survival',
      yearlyCents: 2_400_000,
      startAge: 35,
      endAge: 95,
    },
  ],
  experiences: [
    { ...stamps, id: 'e1', title: 'Japan', costCents: 600_000, targetAge: 36 },
    { ...stamps, id: 'e2', title: 'Someday', costCents: 100_000, targetAge: null },
  ],
}

describe('ageOn', () => {
  it('counts a birthday only once it has happened this year', () => {
    expect(ageOn('1991-06-15', new Date(2026, 5, 14))).toBe(34)
    expect(ageOn('1991-06-15', new Date(2026, 5, 15))).toBe(35)
    expect(ageOn('1991-06-15', new Date(2026, 11, 19))).toBe(35)
  })

  it('counts a February 29 birthday from March 1 in other years', () => {
    expect(ageOn('2000-02-29', new Date(2026, 1, 28))).toBe(25)
    expect(ageOn('2000-02-29', new Date(2026, 2, 1))).toBe(26)
  })
})

describe('buildPlan', () => {
  const today = new Date(2026, 11, 19)

  it('maps saved records to the engine plan', () => {
    expect(buildPlan(records, today)).toEqual({
      startAge: 35,
      endAge: 95,
      retirementAge: 56,
      retirementSpendingCents: null,
      floorCents: 1_000_000,
      targetEndingCents: 0,
      taxRate: 0.22,
      inflationRate: 0.03,
      accounts: [{ id: 'a1', type: '401k', balanceCents: 20_000_000, expectedReturn: 0.05 }],
      contributions: [
        {
          id: 'c1',
          accountId: 'a1',
          kind: 'percentOfIncome',
          incomeId: 'i1',
          percent: 0.1,
          employerPercent: 0.04,
        },
        {
          id: 'c2',
          accountId: 'a1',
          kind: 'fixed',
          yearlyCents: 100_000,
          startAge: 40,
          endAge: null,
        },
      ],
      incomes: [
        { id: 'i1', yearlyCents: 9_000_000, startAge: 35, endAge: null, raiseRate: 0.04 },
        { id: 'i2', yearlyCents: 2_000_000, startAge: 65, endAge: 95, raiseRate: null },
      ],
      spending: [{ id: 's1', yearlyCents: 2_400_000, startAge: 35, endAge: 95 }],
      experiences: [{ id: 'e1', yearlyCents: 600_000, startAge: 36, endAge: 36 }],
    })
  })

  it('is null without a profile', () => {
    expect(buildPlan({ ...records, profile: null }, today)).toBeNull()
  })

  it('is null when the end age is before your current age', () => {
    expect(buildPlan({ ...records, profile: { ...profile, endAge: 30 } }, today)).toBeNull()
  })
})

describe('loadPlanRecords', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
  })

  it('reads every plan table', async () => {
    await saveProfile({
      birthDate: '1991-06-15',
      endAge: 95,
      floorCents: 0,
      targetEndingCents: 0,
      taxRate: 0.2,
      inflationRate: 0.03,
    })
    await saveAccount({ name: 'Cash', type: 'cash', balanceCents: 500_000, expectedReturn: 0 })
    await saveExperience({ title: 'Japan', costCents: 600_000, targetAge: 36 })
    const loaded = await loadPlanRecords()

    expect(loaded.profile).toMatchObject({ birthDate: '1991-06-15' })
    expect(loaded.accounts).toHaveLength(1)
    expect(loaded.experiences).toHaveLength(1)
    expect(loaded.incomes).toEqual([])
  })

  it('has a null profile before one is saved', async () => {
    expect((await loadPlanRecords()).profile).toBeNull()
  })
})
