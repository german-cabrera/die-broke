import { toFutureCents, type Plan, type Projection, type RetirementNeed } from '@/engine'
import { planKpis, type Kpi } from '@/features/plan/kpis'
import { formatCentsCompact } from '@/lib/money'

interface RetirementKpiInputs {
  plan: Plan
  /** In today's dollars. */
  projection: Projection
  /** The same projection in each year's own dollars. */
  shown: Projection
  /** Today's total, before the first year. */
  todayCents: number
  /** From retirementNeed, in today's dollars. */
  need: RetirementNeed
  /** From spendableInRetirement: a year, in today's dollars. */
  couldSpendCents: number | null
  thisYear: number
}

/**
 * The banner's numbers, around the question "do I have enough?": where you
 * are, what retiring needs and what you're on pace for, what you could
 * spend once retired, and how it ends.
 *
 * Balances are in the dollars of their year, as your statements will show
 * them, so your number is the one to look for on them. Spending stays in
 * today's dollars, the only way to picture what it buys.
 */
export function retirementKpis({
  plan,
  projection,
  shown,
  todayCents,
  need,
  couldSpendCents,
  thisYear,
}: RetirementKpiInputs): Kpi[] {
  const shared = planKpis({
    plan,
    projection: shown,
    todayCents,
    spendableCents: null,
    shownAt: (cents, age) => toFutureCents(cents, age, plan),
  })
  const pick = (key: string) => shared.filter((k) => k.key === key)
  // A plan that ends before retirement has nothing to retire on.
  const retires = plan.retirementAge <= plan.endAge
  return [
    ...pick('today'),
    ...(retires ? retirementNumbers(plan, projection, need, couldSpendCents, thisYear) : []),
    ...pick('runsOut'),
    ...pick('ending'),
  ]
}

function retirementNumbers(
  plan: Plan,
  projection: Projection,
  need: RetirementNeed,
  couldSpendCents: number | null,
  thisYear: number,
): Kpi[] {
  const retiredAlready = need.age === plan.startAge
  // At the start of retirement, in that year's dollars.
  const then = (cents: number) => toFutureCents(cents, need.age, plan)
  const needCents = need.cents === null ? null : then(need.cents)
  const onPaceCents = then(need.onPaceCents)
  const spareCents = needCents === null ? null : onPaceCents - needCents
  const plannedCents =
    plan.retirementSpendingCents ??
    projection.rows.find((row) => row.age === plan.retirementAge)?.livingCents ??
    0
  const finite = couldSpendCents !== null && Number.isFinite(couldSpendCents)

  return [
    {
      key: 'need',
      label: 'Your number',
      amount: needCents,
      text: '–',
      warning: needCents === null,
      per: null,
      detail:
        needCents === null
          ? 'No amount reaches your target'
          : retiredAlready
            ? 'What you need now'
            : `In ${thisYear + need.age - plan.startAge}, when you retire`,
    },
    {
      key: 'onPace',
      label: retiredAlready ? 'You have' : 'On pace for',
      amount: onPaceCents,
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
          : `Today's $ · plan ${formatCentsCompact(Math.round(plannedCents / 12))}`,
    },
  ]
}
