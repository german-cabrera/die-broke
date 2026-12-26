import { describe, expect, it } from 'vitest'

import type { Experience } from '@/data'
import type { YearRow } from '@/engine'

import { chartPoints } from './chart-data'
import { shownAt } from './dollars'

const todays = { floorCents: 0, shownAt: (cents: number) => cents }

function row(age: number, endCents: number, preTaxCents = 0): YearRow {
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
    endByTaxCents: { preTax: preTaxCents, roth: 0, taxable: endCents - preTaxCents },
  }
}

function experience(id: string, targetAge: number | null, costCents = 100_000): Experience {
  return {
    id,
    userId: 'local',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    title: `Trip ${id}`,
    costCents,
    targetAge,
  }
}

describe('chartPoints', () => {
  const rows = [row(35, 1_000), row(36, 2_000), row(37, 1_500)]

  it('plots the end-of-year balance at each age', () => {
    expect(chartPoints(rows, [], todays).map((p) => [p.age, p.balanceCents])).toEqual([
      [35, 1_000],
      [36, 2_000],
      [37, 1_500],
    ])
  })

  it('splits each balance by how it is taxed', () => {
    const [point] = chartPoints([row(35, 1_000, 400)], [], todays)

    expect(point).toMatchObject({
      balanceCents: 1_000,
      taxableCents: 600,
      preTaxCents: 400,
      rothCents: 0,
    })
  })

  it('attaches experiences to the year of their target age', () => {
    const points = chartPoints(
      rows,
      [experience('a', 36), experience('b', 36), experience('c', 37)],
      todays,
    )

    expect(points[0].experiences).toEqual([])
    expect(points[1].experiences.map((e) => e.id)).toEqual(['a', 'b'])
    expect(points[2].experiences).toEqual([{ id: 'c', title: 'Trip c', costCents: 100_000 }])
  })

  it('leaves out experiences with no age or outside the plan', () => {
    const points = chartPoints(rows, [experience('none', null), experience('late', 99)], todays)

    expect(points.flatMap((p) => p.experiences)).toEqual([])
  })

  it('converts the cushion and experience costs to the dollars shown', () => {
    // 10% inflation from 35: one of today's dollars is $1.10 during 36. The
    // cushion is measured at the end of each year: $1.10 at the end of 35,
    // $1.21 and $1.331 after that.
    const plan = { startAge: 35, inflationRate: 0.1 }
    const options = { floorCents: 1_000, shownAt: shownAt('future', plan) }
    const points = chartPoints(rows, [experience('a', 36)], options)

    expect(points.map((p) => p.floorCents)).toEqual([1_100, 1_210, 1_331])
    expect(points[1].experiences[0].costCents).toBe(110_000)
    expect(
      chartPoints(rows, [], { ...options, shownAt: shownAt('today', plan) }).map(
        (p) => p.floorCents,
      ),
    ).toEqual([1_000, 1_000, 1_000])
  })
})
