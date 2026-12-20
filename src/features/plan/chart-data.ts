import type { Experience } from '@/data'
import type { YearRow } from '@/engine'

/** One point on the net-worth chart: a year of the projection. */
export interface ChartPoint {
  age: number
  /** The total balance at the end of that year. */
  balanceCents: number
  /** The same balance split by how it's taxed, for the stacked bands. */
  taxableCents: number
  preTaxCents: number
  rothCents: number
  /** Experiences planned for that age, shown as a marker. */
  experiences: Pick<Experience, 'id' | 'title' | 'costCents'>[]
}

/**
 * Turns the engine's yearly rows into chart points, attaching each
 * experience to the year of its target age. Experiences without an age, or
 * outside the plan's years, have no point to attach to and are left out.
 */
export function chartPoints(rows: YearRow[], experiences: Experience[]): ChartPoint[] {
  const byAge = new Map<number, ChartPoint['experiences']>()
  for (const { id, title, costCents, targetAge } of experiences) {
    if (targetAge === null) continue
    byAge.set(targetAge, [...(byAge.get(targetAge) ?? []), { id, title, costCents }])
  }
  return rows.map((row) => ({
    age: row.age,
    balanceCents: row.endCents,
    taxableCents: row.endByTaxCents.taxable,
    preTaxCents: row.endByTaxCents.preTax,
    rothCents: row.endByTaxCents.roth,
    experiences: byAge.get(row.age) ?? [],
  }))
}
