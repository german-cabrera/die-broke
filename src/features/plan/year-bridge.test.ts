import { describe, expect, it } from 'vitest'

import { runProjection, type Plan, type YearRow } from '@/engine'

import { yearBridge } from './year-bridge'

const row = (overrides: Partial<YearRow>): YearRow => ({
  age: 40,
  startCents: 0,
  incomeCents: 0,
  preTaxContributionsCents: 0,
  postTaxContributionsCents: 0,
  employerContributionsCents: 0,
  taxesCents: 0,
  incomeTaxCents: 0,
  livingCents: 0,
  spendingCents: 0,
  experiencesCents: 0,
  extraSpendingCents: 0,
  leftoverCents: 0,
  withdrawalsCents: 0,
  growthCents: 0,
  endCents: 0,
  accountEndCents: {},
  endByTaxCents: { preTax: 0, roth: 0, taxable: 0 },
  ...overrides,
})

describe('yearBridge', () => {
  it('splits a working year into saved, with the match, and growth', () => {
    const steps = yearBridge(
      row({
        preTaxContributionsCents: 11_200_00,
        postTaxContributionsCents: 6_000_00,
        employerContributionsCents: 11_200_00,
        growthCents: 9_800_00,
      }),
    )

    expect(steps).toEqual([
      { key: 'saved', label: 'Saved', cents: 28_400_00, note: 'incl. $11.2K match' },
      { key: 'growth', label: 'Growth', cents: 9_800_00 },
    ])
  })

  it('shows a withdrawal as negative, with its tax', () => {
    const steps = yearBridge(
      row({ taxesCents: 20_000_00, leftoverCents: -48_000_00, withdrawalsCents: 68_000_00 }),
    )

    expect(steps).toEqual([
      { key: 'withdrawn', label: 'Withdrawn', cents: -68_000_00, note: 'incl. $20K tax' },
    ])
  })

  it('counts income you did not spend', () => {
    expect(yearBridge(row({ leftoverCents: 5_000_00 }))).toEqual([
      { key: 'unspent', label: 'Unspent income', cents: 5_000_00 },
    ])
  })

  it('adds up to every year of a projection, start to end', () => {
    const plan: Plan = {
      startAge: 60,
      endAge: 75,
      retirementAge: 63,
      retirementSpendingCents: 50_000_00,
      floorCents: 0,
      targetEndingCents: 0,
      taxRate: 0.25,
      inflationRate: 0.03,
      accounts: [
        { id: 'cash', type: 'cash', balanceCents: 20_000_00, expectedReturn: 0.03 },
        { id: '401k', type: '401k', balanceCents: 400_000_00, expectedReturn: 0.08 },
      ],
      contributions: [
        {
          id: 'k',
          accountId: '401k',
          kind: 'percentOfIncome',
          incomeId: 'pay',
          percent: 0.1,
          employerPercent: 0.05,
        },
      ],
      incomes: [
        { id: 'pay', yearlyCents: 120_000_00, startAge: 50, endAge: null, raiseRate: 0.04 },
        { id: 'ss', yearlyCents: 70_000_00, startAge: 70, endAge: 75, raiseRate: null },
      ],
      spending: [{ id: 'car', yearlyCents: 30_000_00, startAge: 61, endAge: 61 }],
      experiences: [{ id: 'trip', yearlyCents: 15_000_00, startAge: 65, endAge: 65 }],
    }

    for (const year of runProjection(plan).rows) {
      const moved = yearBridge(year).reduce((sum, step) => sum + step.cents, 0)
      expect(year.startCents + moved).toBe(year.endCents)
    }
  })
})
