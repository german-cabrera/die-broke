import { describe, expect, it } from 'vitest'

import type { Experience, Season } from '@/data'
import type { YearRow } from '@/engine'

import { chartPoints } from './chart-data'
import { shownAt } from './dollars'

const todays = { floorCents: 0, shownAt: (cents: number) => cents }

function row(age: number, endCents: number): YearRow {
  return {
    age,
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
    endCents,
    accountEndCents: {},
    endByTaxCents: { preTax: 0, roth: 0, taxable: endCents },
  }
}

const stamps = {
  userId: 'local',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

/** A planned one-off at an age, or for someday when the age is null; fields override. */
function experience(id: string, age: number | null, fields: Partial<Experience> = {}): Experience {
  return {
    ...stamps,
    id,
    title: `Trip ${id}`,
    costCents: 100_000,
    recurrence: 'once',
    seasonId: null,
    startAge: age,
    endAge: age,
    intensity: 2,
    people: '',
    priority: 'want',
    status: 'planned',
    rating: null,
    ...fields,
  }
}

const seasons: Season[] = [{ ...stamps, id: 'late30s', name: 'Late 30s', startAge: 35, endAge: 39 }]

describe('chartPoints', () => {
  const rows = [row(35, 1_000), row(36, 2_000), row(37, 1_500)]

  it('has a point for each year of the projection', () => {
    expect(chartPoints(rows, [], [], todays).map((p) => p.age)).toEqual([35, 36, 37])
  })

  it('attaches experiences to the year of their age', () => {
    const points = chartPoints(
      rows,
      [experience('a', 36), experience('b', 36), experience('c', 37)],
      [],
      todays,
    )

    expect(points[0].experiences).toEqual([])
    expect(points[1].experiences.map((e) => e.id)).toEqual(['a', 'b'])
    expect(points[2].experiences).toEqual([{ id: 'c', title: 'Trip c', costCents: 100_000 }])
  })

  it('places them as the projection does: in a season, and every year if yearly', () => {
    const points = chartPoints(
      rows,
      [
        experience('once', null, { seasonId: 'late30s' }),
        experience('yearly', null, { recurrence: 'yearly', seasonId: 'late30s' }),
      ],
      seasons,
      todays,
    )

    expect(points.map((p) => p.experiences.map((e) => e.id))).toEqual([
      ['yearly'],
      ['yearly'],
      ['once', 'yearly'],
    ])
  })

  it('leaves out experiences for someday, done, or outside the plan', () => {
    const points = chartPoints(
      rows,
      [
        experience('none', null),
        experience('done', 36, { status: 'done' }),
        experience('late', 99),
      ],
      [],
      todays,
    )

    expect(points.flatMap((p) => p.experiences)).toEqual([])
  })

  it('converts the cushion and experience costs to the dollars shown', () => {
    // 10% inflation from 35: one of today's dollars is $1.10 during 36. The
    // cushion is measured at the end of each year: $1.10 at the end of 35,
    // $1.21 and $1.331 after that.
    const plan = { startAge: 35, inflationRate: 0.1 }
    const options = { floorCents: 1_000, shownAt: shownAt('future', plan) }
    const points = chartPoints(rows, [experience('a', 36)], [], options)

    expect(points.map((p) => p.floorCents)).toEqual([1_100, 1_210, 1_331])
    expect(points[1].experiences[0].costCents).toBe(110_000)
    expect(
      chartPoints(rows, [], [], { ...options, shownAt: shownAt('today', plan) }).map(
        (p) => p.floorCents,
      ),
    ).toEqual([1_000, 1_000, 1_000])
  })
})
