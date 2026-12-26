import { describe, expect, it } from 'vitest'

import type { ProjectionSummary, YearRow } from '@/engine'

import { calendarYear, chartRanges, yearEvents, yearFacts } from './year-facts'

describe('chartRanges', () => {
  it('offers the next ten years, working years, retirement and a lifetime', () => {
    expect(chartRanges({ startAge: 27, retirementAge: 46, endAge: 90 })).toEqual([
      { key: 'decade', label: '10 years', fromAge: 27, toAge: 37 },
      { key: 'working', label: 'Working', fromAge: 27, toAge: 45 },
      { key: 'retired', label: 'Retired', fromAge: 45, toAge: 90 },
      { key: 'all', label: 'Lifetime', fromAge: 27, toAge: 90 },
    ])
  })

  it('leaves out stretches that are too short or already over', () => {
    expect(chartRanges({ startAge: 70, retirementAge: 65, endAge: 80 }).map((r) => r.key)).toEqual([
      'all',
    ])
    expect(chartRanges({ startAge: 60, retirementAge: 61, endAge: 70 }).map((r) => r.key)).toEqual([
      'retired',
      'all',
    ])
  })
})

describe('calendarYear', () => {
  it('counts from this year', () => {
    expect(calendarYear(27, 27, 2026)).toBe(2026)
    expect(calendarYear(45, 27, 2026)).toBe(2044)
  })
})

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
  endByTaxCents: { taxable: 0, preTax: 0, roth: 0 },
  ...overrides,
})

describe('yearFacts', () => {
  it('lists what came in and went out, counting the employer match as saved', () => {
    const facts = yearFacts(
      row({
        incomeCents: 140_000_00,
        preTaxContributionsCents: 11_200_00,
        postTaxContributionsCents: 6_000_00,
        employerContributionsCents: 11_200_00,
        taxesCents: 38_640_00,
        livingCents: 84_160_00,
        growthCents: -500_00,
      }),
    )
    expect(facts).toEqual([
      { label: 'Income', cents: 140_000_00 },
      { label: 'Taxes', cents: 38_640_00 },
      { label: 'Lived on', cents: 84_160_00 },
      { label: 'Saved', cents: 28_400_00 },
      { label: 'Growth', cents: -500_00 },
    ])
  })
})

describe('yearEvents', () => {
  const plan = { startAge: 27, retirementAge: 46, endAge: 90, floorCents: 100_000_00 }
  const summary: ProjectionSummary = {
    peak: { age: 45, balanceCents: 1 },
    depletionAge: 80,
    floorBreachAge: 75,
    endingCents: -1,
    onTrack: false,
  }

  it('calls out retiring, the peak, the cushion, running out and the end', () => {
    expect(yearEvents(46, plan, summary)).toEqual([{ text: 'You retire', warning: false }])
    expect(yearEvents(45, plan, summary)).toEqual([{ text: 'Peak', warning: false }])
    expect(yearEvents(75, plan, summary)).toEqual([
      { text: 'Below your safety cushion', warning: true },
    ])
    expect(yearEvents(80, plan, summary)).toEqual([{ text: 'Money runs out', warning: true }])
    expect(yearEvents(90, plan, summary)).toEqual([{ text: 'Plan ends', warning: false }])
    expect(yearEvents(50, plan, summary)).toEqual([])
  })

  it('skips the cushion when there is none', () => {
    expect(yearEvents(75, { ...plan, floorCents: 0 }, summary)).toEqual([])
  })
})
