import { describe, expect, it } from 'vitest'

import type { Experience, Season } from '@/data'

import { laneColumns, laneItems, type LaneItem } from './lane'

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

describe('laneColumns', () => {
  const item = (title: string, startAge: number): LaneItem => ({
    id: title,
    title,
    startAge,
    endAge: startAge,
    approximate: false,
    done: false,
  })
  const shape = (columns: ReturnType<typeof laneColumns>) =>
    columns.map((c) => [c.key, c.startAge, c.endAge, c.items.map((i) => i.title)])

  it('makes a column of each season, cut to the ages shown, holding what starts in it', () => {
    const items = [item('Surf', 33), item('Ski', 35), item('Trek', 37)]
    expect(shape(laneColumns(seasons, items, { fromAge: 32, toAge: 39 }))).toEqual([
      ['early30s', 32, 34, ['Surf']],
      ['late30s', 35, 39, ['Ski', 'Trek']],
    ])
  })

  it('fills the ages between seasons a decade at a time', () => {
    const items = [item('Cruise', 66)]
    expect(shape(laneColumns(seasons, items, { fromAge: 38, toAge: 72 }))).toEqual([
      ['late30s', 38, 39, []],
      ['gap-40', 40, 49, []],
      ['gap-50', 50, 59, []],
      ['gap-60', 60, 69, ['Cruise']],
      ['gap-70', 70, 72, []],
    ])
  })

  it('covers every age when there are no seasons', () => {
    expect(shape(laneColumns([], [], { fromAge: 47, toAge: 61 }))).toEqual([
      ['gap-47', 47, 49, []],
      ['gap-50', 50, 59, []],
      ['gap-60', 60, 61, []],
    ])
  })
})
