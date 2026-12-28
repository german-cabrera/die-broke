import type { Experience } from '@/data'
import type { YearRow } from '@/engine'

/** What the chart marks on a year of the projection, besides its balance. */
export interface ChartPoint {
  age: number
  /** The safety cushion at the end of that year: flat in today's dollars, rising in future dollars. */
  floorCents: number
  /** Experiences planned for that age, shown as a marker. */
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
 * experience to the year of its target age. Experiences without an age, or
 * outside the plan's years, have no point to attach to and are left out.
 * The cushion and experience costs are in today's dollars, so they're
 * converted to match the rows: an experience is paid during its year, and
 * the cushion is measured at the end of each year, like the balance.
 */
export function chartPoints(
  rows: YearRow[],
  experiences: Experience[],
  { floorCents, shownAt }: ChartOptions,
): ChartPoint[] {
  const byAge = new Map<number, ChartPoint['experiences']>()
  for (const { id, title, costCents, targetAge } of experiences) {
    if (targetAge === null) continue
    const shown = { id, title, costCents: shownAt(costCents, targetAge) }
    byAge.set(targetAge, [...(byAge.get(targetAge) ?? []), shown])
  }
  return rows.map((row) => ({
    age: row.age,
    floorCents: shownAt(floorCents, row.age + 1),
    experiences: byAge.get(row.age) ?? [],
  }))
}
