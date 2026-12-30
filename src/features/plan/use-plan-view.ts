import { useMemo } from 'react'

import {
  inFutureDollars,
  retirementNeed,
  runProjection,
  spendableInRetirement,
  type Plan,
} from '@/engine'

import { kpiDetails } from './kpi-details'
import { planKpis } from './kpis'

/**
 * A plan's projection, in today's dollars and in each year's own, your
 * number and the headline numbers. The searches run the projection about a
 * hundred times, so only when the plan changes.
 */
export function usePlanView(plan: Plan | null | undefined, thisYear: number) {
  return useMemo(() => {
    if (!plan) return null
    const projection = runProjection(plan)
    const shown = inFutureDollars(projection, plan)
    const need = retirementNeed(plan)
    const todayCents = projection.rows[0].startCents
    const couldSpendCents = spendableInRetirement(plan)
    const inputs = { plan, projection, shown, need, couldSpendCents, thisYear }
    const kpis = planKpis({ ...inputs, todayCents })
    const details = kpiDetails(inputs)
    return { plan, projection, shown, need, todayCents, kpis, details }
  }, [plan, thisYear])
}
