import { runProjection } from './projection'
import type { Plan } from './types'

/**
 * The earliest age you could retire, spending spendingCents a year once
 * retired, and stay on track: no year below the safety cushion, and an
 * ending at or above the target. null if no age through the end of the plan
 * does.
 *
 * It tries each age in turn from your age now, which means retiring this
 * year, with one projection each. Everything else stays as planned:
 * salaries and savings set to end at retirement stop at the age tried.
 * The spending is fixed rather than left to follow what you lived on, so
 * every age is measured against the same amount. Like the other searches,
 * it assumes every account earns its expected return every year.
 */
export function earliestRetirementAge(plan: Plan, spendingCents: number): number | null {
  for (let age = plan.startAge; age <= plan.endAge; age++) {
    const tried = { ...plan, retirementAge: age, retirementSpendingCents: spendingCents }
    if (runProjection(tried).summary.onTrack) return age
  }
  return null
}
