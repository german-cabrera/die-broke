import type { Plan, ProjectionSummary, YearRow } from '@/engine'

/** How many retired years the climb shows, so you see saving turn into spending. */
export const RETIRED_YEARS_SHOWN = 3

export type SourceKey = 'had' | 'saved' | 'growth' | 'short'

/**
 * Where a balance came from, in the order the parts stack on the chart
 * (bottom first) and are listed in legends. What you put in is neutral;
 * growth is the one color, so it's what stands out as it takes over.
 */
export const sources = [
  { key: 'had', label: "Today's balance", color: 'var(--viz-had)' },
  { key: 'saved', label: 'Saved, with the match', color: 'var(--viz-saved)' },
  { key: 'growth', label: 'Growth', color: 'var(--viz-growth)' },
  { key: 'short', label: 'Short', color: 'var(--destructive)' },
] as const satisfies readonly { key: SourceKey; label: string; color: string }[]

export type Sources = Record<SourceKey, number>

/**
 * Where each year's ending balance came from: what you have today, what you
 * saved since (your employer's match and unspent income included) and what
 * it grew. Withdrawals come out of each in proportion to its share, so the
 * three always add up to the balance. A balance below zero is all short,
 * and money that comes in after that counts as saved.
 */
export function moneySources(rows: YearRow[]): Sources[] {
  let had = Math.max(rows[0]?.startCents ?? 0, 0)
  let saved = 0
  let growth = 0
  return rows.map((row) => {
    const added =
      row.preTaxContributionsCents +
      row.postTaxContributionsCents +
      row.employerContributionsCents +
      Math.max(row.leftoverCents, 0)
    saved += added
    // What's left of the change, which is the row's growth give or take rounding.
    growth += row.endCents - row.startCents - added + row.withdrawalsCents
    const before = had + saved + growth
    if (row.endCents <= 0) {
      had = saved = growth = 0
      return { had: 0, saved: 0, growth: 0, short: row.endCents }
    }
    if (before <= 0) {
      had = growth = 0
      saved = row.endCents
    } else {
      const kept = row.endCents / before
      had *= kept
      saved *= kept
      growth *= kept
    }
    const parts = { had: Math.round(had), saved: Math.round(saved) }
    return { ...parts, growth: row.endCents - parts.had - parts.saved, short: 0 }
  })
}

export interface Milestone {
  /** The share of your number reached: 0.25, 0.5 or 0.75. */
  share: number
  /** The age whose year-end balance first reaches it. */
  age: number
}

/**
 * The years your balance first reaches a quarter, half and three-quarters
 * of your number, before the year you retire on it. One you've passed
 * already, or won't reach in time, isn't a milestone.
 */
export function milestones(rows: YearRow[], number: { age: number; cents: number }): Milestone[] {
  if (number.cents <= 0 || rows.length === 0) return []
  return [0.25, 0.5, 0.75].flatMap((share) => {
    const goal = share * number.cents
    if (rows[0].startCents >= goal) return []
    const row = rows.find((r) => r.age < number.age && r.endCents >= goal)
    return row ? [{ share, age: row.age }] : []
  })
}

/**
 * The first working year your money grows by more than you save, when that's
 * still to come: null if it already does, never will, or you save nothing.
 */
export function growthPassesSaving(rows: YearRow[], retirementAge: number): number | null {
  const working = rows.filter((row) => row.age < retirementAge)
  const passed = working.findIndex((row) => {
    const saved =
      row.preTaxContributionsCents + row.postTaxContributionsCents + row.employerContributionsCents
    return saved > 0 && row.growthCents > saved
  })
  return passed > 0 ? working[passed].age : null
}

/**
 * The years the climb shows: from today until a few years into retirement.
 * Null when there's no climb to show: you're retired already, retire within
 * three years, or not before the plan ends.
 */
export function climbRange({
  startAge,
  retirementAge,
  endAge,
}: Pick<Plan, 'startAge' | 'retirementAge' | 'endAge'>) {
  if (retirementAge - startAge < 3 || retirementAge > endAge) return null
  return { fromAge: startAge, toAge: Math.min(endAge, retirementAge + RETIRED_YEARS_SHOWN - 1) }
}

/** True when money runs out or drops below the safety cushion: then retirement is the story. */
export function inTrouble(summary: ProjectionSummary): boolean {
  return summary.depletionAge !== null || summary.floorBreachAge !== null
}
