import { experienceYears, type Experience, type Season } from '@/data'
import type { YearRow } from '@/engine'

/** What the chart marks on a year of the projection, besides its balance. */
export interface ChartPoint {
  age: number
  /** The safety cushion at the end of that year: flat in today's dollars, rising in future dollars. */
  floorCents: number
  /** Experiences paid for that year, shown as a marker. */
  experiences: Pick<Experience, 'id' | 'title' | 'costCents'>[]
}

interface ChartOptions {
  /** The safety cushion, in today's dollars. */
  floorCents: number
  /** Turns today's dollars in the year you're an age into the dollars the rows are in. */
  shownAt: (cents: number, age: number) => number
}

/**
 * Turns the engine's yearly rows into chart points, attaching each
 * experience to every year it's paid, as the projection places it. Those
 * not counted (someday or done), or outside the plan's years, have no point
 * to attach to and are left out.
 * The cushion and experience costs are in today's dollars, so they're
 * converted to match the rows: an experience is paid during its year, and
 * the cushion is measured at the end of each year, like the balance.
 */
export function chartPoints(
  rows: YearRow[],
  experiences: Experience[],
  seasons: Season[],
  { floorCents, shownAt }: ChartOptions,
): ChartPoint[] {
  const byAge = new Map<number, ChartPoint['experiences']>()
  for (const experience of experiences) {
    const years = experienceYears(experience, seasons)
    if (!years) continue
    const { id, title, costCents } = experience
    for (let age = years.startAge; age <= years.endAge; age++) {
      const shown = { id, title, costCents: shownAt(costCents, age) }
      byAge.set(age, [...(byAge.get(age) ?? []), shown])
    }
  }
  return rows.map((row) => ({
    age: row.age,
    floorCents: shownAt(floorCents, row.age + 1),
    experiences: byAge.get(row.age) ?? [],
  }))
}
