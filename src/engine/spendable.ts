import { runProjection, type ProjectionOptions } from './projection'
import type { Plan } from './types'

/**
 * The most you could add to spending in every year and stay on track: no
 * year below the floor, and an ending at or above the target. Negative means
 * you'd need to cut that much a year.
 *
 * Every account is assumed to earn its expected return every year, so this
 * is only as safe as that assumption; show it alongside the return.
 */
export function spendableEveryYear(plan: Plan): number | null {
  return largestOnTrack(plan, (cents) => ({ extraEveryYearCents: cents }))
}

/** Like spendableEveryYear, but for one extra amount in the first year only. */
export function spendableThisYear(plan: Plan): number | null {
  return largestOnTrack(plan, (cents) => ({ extraFirstYearCents: cents }))
}

/**
 * Binary search for the largest whole number of cents that keeps the plan on
 * track. More extra spending never raises a balance, so the answer is the
 * boundary between amounts that work and amounts that don't. Returns null if
 * no amount works, and Infinity if every amount tried does.
 */
function largestOnTrack(plan: Plan, extra: (cents: number) => ProjectionOptions): number | null {
  const onTrack = (cents: number) => runProjection(plan, extra(cents)).summary.onTrack

  // Start from a scale comparable to all the money involved, then widen.
  const base = runProjection(plan)
  const flows = base.rows.reduce(
    (sum, r) => sum + r.incomeCents + r.taxesCents + r.spendingCents + r.experiencesCents,
    0,
  )
  const scale =
    1 +
    Math.abs(base.rows[0].startCents) +
    flows +
    Math.abs(plan.floorCents) +
    Math.abs(plan.targetEndingCents)

  let low = -scale
  let high = scale
  for (let i = 0; i < 10 && !onTrack(low); i++) low *= 2
  if (!onTrack(low)) return null
  for (let i = 0; i < 10 && onTrack(high); i++) high *= 2
  if (onTrack(high)) return Infinity

  return largestBetween(onTrack, low, high)
}

/**
 * The most you could spend a year once retired, in place of your retirement
 * spending, and stay on track: no year below the floor, and an ending at or
 * above the target. null if even spending nothing wouldn't do it, and
 * Infinity if every amount tried works.
 *
 * Like spendableEveryYear, it assumes every account earns its expected
 * return every year.
 */
export function spendableInRetirement(plan: Plan): number | null {
  const onTrack = (cents: number) =>
    runProjection({ ...plan, retirementSpendingCents: cents }).summary.onTrack
  if (!onTrack(0)) return null
  let high = Math.max(plan.retirementSpendingCents ?? 0, 10_000_000)
  for (let i = 0; i < 20 && onTrack(high); i++) high *= 2
  if (onTrack(high)) return Infinity
  return largestBetween(onTrack, 0, high)
}

/** Binary search between low, which passes, and high, which doesn't: the largest whole number of cents that passes. */
function largestBetween(passes: (cents: number) => boolean, low: number, high: number): number {
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (passes(middle)) low = middle
    else high = middle
  }
  return low
}
