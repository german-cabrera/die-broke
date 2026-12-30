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

/** The seasons that overlap the ages shown, youngest first, cut to them. */
export function laneSeasons(seasons: Season[], { fromAge, toAge }: Ages) {
  return [...seasons]
    .filter((s) => s.endAge >= fromAge && s.startAge <= toAge)
    .sort((a, b) => a.startAge - b.startAge)
    .map((season) => ({
      season,
      startAge: Math.max(season.startAge, fromAge),
      endAge: Math.min(season.endAge, toAge),
    }))
}

/**
 * Puts each span in the first row where it fits after the last span there,
 * at least `gap` apart, so none overlap. Spans go in the order given, and
 * the result is each one's row, from 0.
 */
export function packRows(spans: { start: number; end: number }[], gap: number): number[] {
  const rowEnds: number[] = []
  return spans.map(({ start, end }) => {
    let row = rowEnds.findIndex((rowEnd) => rowEnd + gap <= start)
    if (row === -1) row = rowEnds.push(end) - 1
    else rowEnds[row] = end
    return row
  })
}
