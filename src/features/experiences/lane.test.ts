import { describe, expect, it } from 'vitest'

import type { Experience, Season } from '@/data'

import { laneItems, laneSeasons, packRows } from './lane'

const stamps = {
  userId: 'local',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}
const season = (id: string, startAge: number, endAge: number): Season => ({
  ...stamps,
  id,
  name: id,
  startAge,
  endAge,
})
const seasons = [season('late30s', 35, 39), season('early30s', 30, 34), season('20s', 20, 29)]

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

describe('laneItems', () => {
  it('places experiences at their ages, oldest first, done ones included', () => {
    const items = laneItems(
      [
        experience('Ski', { recurrence: 'yearly', startAge: 36, endAge: 44 }),
        experience('Surf', { seasonId: 'early30s' }),
        experience('Wedding', { startAge: 33, endAge: 33, status: 'done' }),
        experience('Someday'),
      ],
      seasons,
      { fromAge: 32, toAge: 90 },
    )
    expect(items).toEqual([
      { id: 'Surf', title: 'Surf', startAge: 32, endAge: 32, approximate: true, done: false },
      { id: 'Wedding', title: 'Wedding', startAge: 33, endAge: 33, approximate: false, done: true },
      { id: 'Ski', title: 'Ski', startAge: 36, endAge: 44, approximate: false, done: false },
    ])
  })

  it('cuts spans to the ages shown, and leaves out what falls outside them', () => {
    const items = laneItems(
      [
        experience('Gym', { recurrence: 'yearly', startAge: 25, endAge: 40 }),
        experience('Back then', { startAge: 22, endAge: 22 }),
      ],
      seasons,
      { fromAge: 32, toAge: 38 },
    )
    expect(items.map((i) => [i.title, i.startAge, i.endAge])).toEqual([['Gym', 32, 38]])
  })
})

describe('laneSeasons', () => {
  it('keeps the seasons in the ages shown, youngest first, cut to them', () => {
    expect(
      laneSeasons(seasons, { fromAge: 32, toAge: 37 }).map((s) => [
        s.season.id,
        s.startAge,
        s.endAge,
      ]),
    ).toEqual([
      ['early30s', 32, 34],
      ['late30s', 35, 37],
    ])
  })
})

describe('packRows', () => {
  it('puts each span in the first row with room for it', () => {
    const spans = [
      { start: 0, end: 50 },
      { start: 40, end: 60 },
      { start: 55, end: 70 },
      { start: 64, end: 80 },
    ]
    expect(packRows(spans, 4)).toEqual([0, 1, 0, 1])
  })
})
