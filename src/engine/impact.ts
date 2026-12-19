import { runProjection } from './projection'
import type { Plan, ProjectionSummary } from './types'

export interface ExperienceImpact {
  withExperience: ProjectionSummary
  withoutExperience: ProjectionSummary
  /** What you pay for it, adding up every year it happens. */
  paidCents: number
  /**
   * How much lower the ending balance is with it. Usually more than
   * paidCents, because the money would otherwise have kept growing.
   */
  endingCostCents: number
  /** How much lower the peak balance is with it. */
  peakCostCents: number
}

/** Compares the plan with and without one of its experiences. */
export function impactOf(plan: Plan, experienceId: string): ExperienceImpact {
  const experience = plan.experiences.find((e) => e.id === experienceId)
  if (!experience) throw new Error(`No experience with id ${experienceId} in this plan`)

  const withExperience = runProjection(plan).summary
  const withoutExperience = runProjection({
    ...plan,
    experiences: plan.experiences.filter((e) => e.id !== experienceId),
  }).summary

  const years = Math.max(
    0,
    Math.min(experience.endAge, plan.endAge) - Math.max(experience.startAge, plan.startAge) + 1,
  )
  return {
    withExperience,
    withoutExperience,
    paidCents: experience.yearlyCents * years,
    endingCostCents: withoutExperience.endingCents - withExperience.endingCents,
    peakCostCents: withoutExperience.peak.balanceCents - withExperience.peak.balanceCents,
  }
}
