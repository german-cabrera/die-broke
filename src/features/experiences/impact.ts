import {
  inFutureDollars,
  inflationFactor,
  retirementNeed,
  runProjection,
  toFutureCents,
  type Plan,
} from '@/engine'

/** What one experience does to your money, measured when you retire. */
export interface LifeImpact {
  /** Each year's balance without it, in that year's own dollars, a row per age. */
  withoutCents: number[]
  /** What you pay for it in all, every year it's counted, in today's dollars. */
  paidCents: number
  /**
   * How much less you retire with, in the dollars of that year: what it
   * costs you plus the growth that money would have earned by then. null
   * when none of it comes before you retire.
   */
  retireCents: number | null
  /**
   * retireCents as a multiple of what you pay before retiring, both in
   * today's dollars: how much the growth adds. null with retireCents.
   */
  timesPrice: number | null
  /**
   * How much more your number is, the least you need when you retire, in
   * the dollars of that year. null when none of it comes once you're
   * retired, or when no amount is enough.
   */
  numberCents: number | null
  /** What it costs in weeks of your take-home pay today; null when you have no pay. */
  weeksOfWork: number | null
}

/**
 * Runs the plan with and without one experience and compares them when you
 * retire: what you're on pace for, for what comes before, and your number,
 * for what comes after. Not at the end of your plan: decades of growth
 * make any cost look huge there, and money left then is money unused.
 * null for an experience the plan doesn't count: someday, or done.
 *
 * Balances are in each year's own dollars, like the rest of the page; what
 * you pay and earn is in today's.
 */
export function lifeImpact(plan: Plan, experienceId: string): LifeImpact | null {
  const experience = plan.experiences.find((e) => e.id === experienceId)
  if (!experience) return null
  const without = { ...plan, experiences: plan.experiences.filter((e) => e.id !== experienceId) }
  const projection = runProjection(plan)
  const withRows = inFutureDollars(projection, plan).rows
  const withoutRows = inFutureDollars(runProjection(without), plan).rows

  const yearsIn = (from: number, to: number) =>
    Math.max(0, Math.min(experience.endAge, to) - Math.max(experience.startAge, from) + 1)
  const paidCents = experience.yearlyCents * yearsIn(plan.startAge, plan.endAge)
  // Retirement is in the plan when it starts by the plan's last year; you
  // retire on the balance at the end of your last working year.
  const retiresInPlan = plan.retirementAge <= plan.endAge
  const working = plan.retirementAge > plan.startAge
  const paidBeforeCents = experience.yearlyCents * yearsIn(plan.startAge, plan.retirementAge - 1)
  const lastWorking = withRows.findIndex((row) => row.age === plan.retirementAge - 1)
  const retireCents =
    retiresInPlan && working && paidBeforeCents > 0 && lastWorking !== -1
      ? withoutRows[lastWorking].endCents - withRows[lastWorking].endCents
      : null
  const timesPrice =
    retireCents === null
      ? null
      : retireCents / inflationFactor(plan.retirementAge, plan) / paidBeforeCents

  const paidAfter = yearsIn(Math.max(plan.retirementAge, plan.startAge), plan.endAge) > 0
  let numberCents: number | null = null
  if (retiresInPlan && paidAfter) {
    const [need, needWithout] = [retirementNeed(plan), retirementNeed(without)]
    if (need.cents !== null && needWithout.cents !== null) {
      numberCents = toFutureCents(need.cents - needWithout.cents, need.age, plan)
    }
  }

  const [first] = projection.rows
  const takeHomeCents = first.incomeCents - first.preTaxContributionsCents - first.incomeTaxCents

  return {
    withoutCents: withoutRows.map((row) => row.endCents),
    paidCents,
    retireCents,
    timesPrice,
    numberCents,
    weeksOfWork: working && takeHomeCents > 0 ? (paidCents / takeHomeCents) * 52 : null,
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
