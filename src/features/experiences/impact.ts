import { inFutureDollars, runProjection, type Plan } from '@/engine'

/** What one experience does to your money over your life. */
export interface LifeImpact {
  /** Each year's balance without it, in that year's own dollars, a row per age. */
  withoutCents: number[]
  /** What you pay for it in all, every year it's counted, in today's dollars. */
  paidCents: number
  /**
   * How much less is left at the end of your plan, in that year's dollars.
   * More than you pay: the money would otherwise have kept growing.
   */
  endingCents: number
  /** How much less you retire with, in the dollars of that year; null if you don't retire in the plan's years. */
  retireCents: number | null
  /** What it costs in weeks of your take-home pay today; null when you have no pay. */
  weeksOfWork: number | null
}

/**
 * Runs the plan with and without one experience and compares them. null
 * for an experience the plan doesn't count: someday, or done.
 *
 * Balances are in each year's own dollars, like the rest of the page; what
 * you pay and earn is in today's.
 */
export function lifeImpact(plan: Plan, experienceId: string): LifeImpact | null {
  const experience = plan.experiences.find((e) => e.id === experienceId)
  if (!experience) return null
  const projection = runProjection(plan)
  const withRows = inFutureDollars(projection, plan).rows
  const withoutRows = inFutureDollars(
    runProjection({
      ...plan,
      experiences: plan.experiences.filter((e) => e.id !== experienceId),
    }),
    plan,
  ).rows
  const less = (age: number) => {
    const i = withRows.findIndex((row) => row.age === age)
    return i === -1 ? null : withoutRows[i].endCents - withRows[i].endCents
  }

  const years =
    Math.min(experience.endAge, plan.endAge) - Math.max(experience.startAge, plan.startAge) + 1
  const paidCents = experience.yearlyCents * Math.max(years, 0)
  // You retire on the balance at the end of your last working year.
  const retires = plan.retirementAge > plan.startAge && plan.retirementAge <= plan.endAge
  const [first] = projection.rows
  const takeHomeCents = first.incomeCents - first.preTaxContributionsCents - first.incomeTaxCents
  const working = plan.startAge < plan.retirementAge && takeHomeCents > 0

  return {
    withoutCents: withoutRows.map((row) => row.endCents),
    paidCents,
    endingCents: less(plan.endAge) ?? 0,
    retireCents: retires ? less(plan.retirementAge - 1) : null,
    weeksOfWork: working ? (paidCents / takeHomeCents) * 52 : null,
  }
}

/** Weeks of work in words: "About 3 days", "About 2 weeks", "About 4 months", "About 1.5 years". */
export function workText(weeks: number): string {
  const about = (n: number, unit: string) => `About ${n} ${unit}${n === 1 ? '' : 's'}`
  if (weeks < 1) return about(Math.max(1, Math.round(weeks * 5)), 'day')
  if (weeks < 9) return about(Math.round(weeks), 'week')
  if (weeks < 104) return about(Math.round(weeks / (52 / 12)), 'month')
  return `About ${Math.round((weeks / 52) * 10) / 10} years`
}
