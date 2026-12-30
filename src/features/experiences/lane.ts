import type { Experience, Season } from '@/data'

import { placedAges } from './groups'

/** An experience as the timeline places it. */
export interface LaneItem {
  id: string
  title: string
  startAge: number
  endAge: number
  /** A one-off in a season: counted in its middle year until it has an age. */
  approximate: boolean
  done: boolean
}

interface Ages {
  fromAge: number
  toAge: number
}

/**
 * The experiences the timeline can place, oldest first: every one with a
 * season or ages, done ones included, cut to the ages shown. Someday ones,
 * and ones wholly outside those ages, have nowhere to go.
 */
export function laneItems(
  experiences: Experience[],
  seasons: Season[],
  { fromAge, toAge }: Ages,
): LaneItem[] {
  return experiences
    .flatMap((experience) => {
      const ages = placedAges(experience, seasons)
      if (!ages || ages.endAge < fromAge || ages.startAge > toAge) return []
      return [
        {
          id: experience.id,
          title: experience.title,
          startAge: Math.max(ages.startAge, fromAge),
          endAge: Math.min(ages.endAge, toAge),
          approximate: experience.seasonId !== null && experience.recurrence === 'once',
          done: experience.status === 'done',
        },
      ]
    })
    .sort((a, b) => a.startAge - b.startAge || a.title.localeCompare(b.title))
}

/** A stretch of the timeline's lane: a season, or ages between seasons. */
export interface LaneColumn {
  /** The season's id, or "gap-" and the first age. */
  key: string
  season: Season | null
  startAge: number
  endAge: number
  /** The experiences that start in it, oldest first. */
  items: LaneItem[]
}

/**
 * Splits the ages shown into columns: each season, cut to those ages, and
 * the ages no season covers, a decade at a time. Every experience goes in
 * the column its first age is in, so each column lists what starts in it.
 */
export function laneColumns(
  seasons: Season[],
  items: LaneItem[],
  { fromAge, toAge }: Ages,
): LaneColumn[] {
  const sorted = [...seasons]
    .filter((s) => s.endAge >= fromAge && s.startAge <= toAge)
    .sort((a, b) => a.startAge - b.startAge)
  const columns: Omit<LaneColumn, 'items'>[] = []
  const gap = (from: number, to: number) => {
    for (let start = from; start <= to; start = Math.floor(start / 10) * 10 + 10) {
      const end = Math.min(to, Math.floor(start / 10) * 10 + 9)
      columns.push({ key: `gap-${start}`, season: null, startAge: start, endAge: end })
    }
  }
  let age = fromAge
  for (const season of sorted) {
    const startAge = Math.max(season.startAge, fromAge)
    if (startAge > age) gap(age, startAge - 1)
    const endAge = Math.min(season.endAge, toAge)
    columns.push({ key: season.id, season, startAge, endAge })
    age = endAge + 1
  }
  if (age <= toAge) gap(age, toAge)
  return columns.map((column) => ({
    ...column,
    items: items.filter(
      (item) => column.startAge <= item.startAge && item.startAge <= column.endAge,
    ),
  }))
}
