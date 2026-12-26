import type { Plan, Projection, RetirementNeed } from '@/engine'
import { planKpis, type Kpi } from '@/features/plan/kpis'
import { formatCentsCompact } from '@/lib/money'

interface RetirementKpiInputs {
  plan: Plan
  /** In today's dollars. */
  projection: Projection
  /** Today's total, before the first year. */
  todayCents: number
  /** From retirementNeed. */
  need: RetirementNeed
  /** From spendableInRetirement: a year. */
  couldSpendCents: number | null
}

/**
 * The banner's numbers, around the question "do I have enough?": where you
 * are, what retiring needs and what you're on pace for, what you could
 * spend once retired, and how it ends. All in today's dollars, the only
 * way to compare a number decades away with your money now.
 */
export function retirementKpis({
  plan,
  projection,
  todayCents,
  need,
  couldSpendCents,
}: RetirementKpiInputs): Kpi[] {
  const shared = planKpis({
    plan,
    projection,
    todayCents,
    spendableCents: null,
    shownAt: (cents) => cents,
  })
  const pick = (key: string) => shared.filter((k) => k.key === key)
  // A plan that ends before retirement has nothing to retire on.
  const retires = plan.retirementAge <= plan.endAge
  return [
    ...pick('today'),
    ...(retires ? retirementNumbers(plan, projection, need, couldSpendCents) : []),
    ...pick('runsOut'),
    ...pick('ending'),
  ]
}

function retirementNumbers(
  plan: Plan,
  projection: Projection,
  need: RetirementNeed,
  couldSpendCents: number | null,
): Kpi[] {
  const retiredAlready = need.age === plan.startAge
  const spareCents = need.cents === null ? null : need.onPaceCents - need.cents
  const plannedCents =
    plan.retirementSpendingCents ??
    projection.rows.find((row) => row.age === plan.retirementAge)?.livingCents ??
    0
  const finite = couldSpendCents !== null && Number.isFinite(couldSpendCents)

  return [
    {
      key: 'need',
      label: 'Your number',
      amount: need.cents,
      text: '–',
      warning: need.cents === null,
      per: null,
      detail:
        need.cents === null
          ? 'No amount reaches your target'
          : retiredAlready
            ? 'What you need now'
            : `To retire at ${need.age}`,
    },
    {
      key: 'onPace',
      label: retiredAlready ? 'You have' : 'On pace for',
      amount: need.onPaceCents,
      text: '',
      warning: spareCents !== null && spareCents < 0,
      per: null,
      detail:
        spareCents === null
          ? `At ${need.age}`
          : spareCents >= 0
            ? `${formatCentsCompact(spareCents)} more than you need`
            : `${formatCentsCompact(-spareCents)} short`,
    },
    {
      key: 'couldSpend',
      label: 'Could spend retired',
      amount: finite ? Math.floor(couldSpendCents / 12) : null,
      text: couldSpendCents === null ? '–' : 'No limit',
      warning: couldSpendCents === null,
      per: 'month',
      detail:
        couldSpendCents === null
          ? 'Short even spending nothing'
          : `Planned ${formatCentsCompact(Math.round(plannedCents / 12))}/mo`,
    },
  ]
}
