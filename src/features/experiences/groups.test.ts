import { describe, expect, it } from 'vitest'

import type { Experience, Season } from '@/data'

import { describeExperience, groupExperiences } from './groups'

const stamps = {
  userId: 'local',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}
const season = (id: string, name: string, startAge: number, endAge: number): Season => ({
  ...stamps,
  id,
  name,
  startAge,
  endAge,
})
const seasons = [season('late30s', 'Late 30s', 35, 39), season('early30s', 'Early 30s', 30, 34)]

/** A planned one-off for someday; fields override. */
function experience(title: string, fields: Partial<Experience> = {}): Experience {
  return {
    ...stamps,
    id: title,
    title,
    costCents: 100_000,
    recurrence: 'once',
    seasonId: null,
    startAge: null,
    endAge: null,
    intensity: 2,
    people: '',
    priority: 'want',
    status: 'planned',
    rating: null,
    ...fields,
  }
}

describe('groupExperiences', () => {
  it('lists every season youngest first, then ages outside them, then someday', () => {
    const groups = groupExperiences(
      [
        experience('Someday trip'),
        experience('At 31', { startAge: 31, endAge: 31 }),
        experience('In early 30s', { seasonId: 'early30s' }),
        experience('At 45', { startAge: 45, endAge: 45 }),
      ],
      seasons,
    )

    expect(groups.map((g) => [g.title, g.experiences.map((e) => e.title)])).toEqual([
      ['Early 30s', ['At 31', 'In early 30s']],
      ['Late 30s', []],
      ['Not in a season', ['At 45']],
      ['Someday', ['Someday trip']],
    ])
  })

  it('adds up what each season costs, yearly ones every year', () => {
    const [early] = groupExperiences(
      [
        experience('Trip', { seasonId: 'early30s', costCents: 600_000 }),
        experience('Skiing', { seasonId: 'early30s', recurrence: 'yearly', costCents: 200_000 }),
      ],
      seasons,
    )

    expect(early.costCents).toBe(600_000 + 5 * 200_000)
  })

  it('puts an experience whose season is gone in someday', () => {
    expect(groupExperiences([experience('Lost', { seasonId: 'gone' })], seasons)).toMatchObject([
      { title: 'Early 30s' },
      { title: 'Late 30s' },
      { title: 'Someday', experiences: [{ title: 'Lost' }] },
    ])
  })
})

describe('describeExperience', () => {
  const plan = { startAge: 30, inflationRate: 0.1 }

  it('says when it is paid, and about what a future one-off will cost then', () => {
    const at = (fields: Partial<Experience>) =>
      describeExperience(experience('Trip', fields), seasons, plan).when

    expect(at({ startAge: 32, endAge: 32 })).toBe('$1,000 at 32 (about $1,210 then)')
    expect(at({ seasonId: 'early30s' })).toBe(
      '$1,000 in Early 30s, counted at 32 (about $1,210 then)',
    )
    expect(at({ seasonId: 'late30s', recurrence: 'yearly' })).toBe(
      '$1,000 a year, every year of Late 30s',
    )
    expect(at({ recurrence: 'yearly', startAge: 40, endAge: 49 })).toBe(
      '$1,000 a year, ages 40 to 49',
    )
    expect(at({})).toBe('$1,000, someday')
    expect(at({ startAge: 30, endAge: 30 })).toBe('$1,000 at 30')
    // $1,000 grown 10% a year for 5 years is $1,610.51: shown to the dollar.
    expect(at({ startAge: 35, endAge: 35 })).toBe('$1,000 at 35 (about $1,611 then)')
  })

  it('lists intensity, who, priority and status, with the rating once done', () => {
    expect(
      describeExperience(
        experience('Trek', { intensity: 4, people: 'Sam', priority: 'must', status: 'booked' }),
        seasons,
        null,
      ).details,
    ).toBe('Hard · with Sam · Must · Booked')
    expect(
      describeExperience(experience('Show', { status: 'done', rating: 5 }), seasons, null).details,
    ).toBe('Light · Want · Done, rated 5 of 5')
  })
})
