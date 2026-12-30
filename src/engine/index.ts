// Public API of the projection engine. Pure TypeScript: no React, storage
// or network code, and the same inputs always give the same outputs.
export { inFutureDollars, inflationFactor, toFutureCents } from './dollars'
export { earliestRetirementAge } from './earliest'
export { impactOf, type ExperienceImpact } from './impact'
export { retirementNeed, type RetirementNeed } from './number'
export {
  afterTaxCents,
  averageReturn,
  leftoverAccount,
  realRate,
  runProjection,
  UNASSIGNED_CASH_ID,
  type ProjectionOptions,
} from './projection'
export { spendableEveryYear, spendableInRetirement, spendableThisYear } from './spendable'
export type * from './types'
