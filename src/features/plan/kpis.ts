import { toFutureCents, type Plan, type Projection, type RetirementNeed } from '@/engine'
import { formatCentsCompact } from '@/lib/money'

/** One headline number in the banner. */
export interface Kpi {
  /** Names the number, so it can be matched with itself before an edit. */
  key: string
  label: string
  /** Cents (a year or a month, as per says), animated and compared; null when the value is words. */
  amount: number | null
  /** Shown when amount is null: "Never", "At 70", "No limit". */
  text: string
  detail: string
  warning: boolean
  /** Good news, such as money that lasts: the detail is shown in the positive color. */
  good?: boolean
  /** A yearly or monthly amount, or null for a balance. */
  per: 'year' | 'month' | null
}

interface KpiInputs {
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

const kpi = (fields: Partial<Kpi> & Pick<Kpi, 'key' | 'label' | 'detail'>): Kpi => ({
  amount: null,
  text: '',
  warning: false,
  per: null,
  ...fields,
})

/**
 * The banner's numbers, around the question "do I have enough?": where you
 * are, what retiring needs and what you're on pace for, what you could
 * spend once retired, and how it ends.
 *
 * Balances are in the dollars of their year, as your statements will show
 * them, so your number is the one to look for on them. Spending stays in
 * today's dollars, the only way to picture what it buys.
 */
export function planKpis({
  plan,
  projection,
  shown,
  todayCents,
  need,
  couldSpendCents,
  thisYear,
}: KpiInputs): Kpi[] {
  const { depletionAge, floorBreachAge, endingCents } = shown.summary
  const targetCents = toFutureCents(plan.targetEndingCents, plan.endAge + 1, plan)
  // A plan that ends before retirement has nothing to retire on.
  const retires = plan.retirementAge <= plan.endAge
  return [
    kpi({ key: 'today', label: 'Today', amount: todayCents, detail: `Age ${plan.startAge}` }),
    ...(retires ? retirementNumbers(plan, projection, need, couldSpendCents, thisYear) : []),
    kpi({
      key: 'runsOut',
      label: 'Money runs out',
      text: depletionAge === null ? 'Never' : `At ${depletionAge}`,
      warning: depletionAge !== null,
      good: depletionAge === null,
      detail:
        floorBreachAge !== null && plan.floorCents > 0
          ? `Below your cushion from ${floorBreachAge}`
          : depletionAge === null
            ? `Lasts past ${plan.endAge}`
            : `Your plan ends at ${plan.endAge}`,
    }),
    kpi({
      key: 'ending',
      label: `Left at ${plan.endAge}`,
      amount: endingCents,
      detail:
        endingCents >= targetCents
          ? `Target ${formatCentsCompact(targetCents)}`
          : `Short of your ${formatCentsCompact(targetCents)} target`,
    }),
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
    kpi({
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
    }),
    kpi({
      key: 'onPace',
      label: retiredAlready ? 'You have' : 'On pace for',
      amount: onPaceCents,
      text: '',
      warning: spareCents !== null && spareCents < 0,
      good: spareCents !== null && spareCents >= 0,
      per: null,
      detail:
        spareCents === null
          ? `At ${need.age}`
          : spareCents >= 0
            ? `${formatCentsCompact(spareCents)} more than you need`
            : `${formatCentsCompact(-spareCents)} short`,
    }),
    kpi({
      key: 'couldSpend',
      label: 'Could spend retired',
      amount: finite ? Math.floor(couldSpendCents / 12) : null,
      text: couldSpendCents === null ? '–' : 'No limit',
      warning: couldSpendCents === null,
      good: couldSpendCents !== null && couldSpendCents >= plannedCents,
      per: 'month',
      detail:
        couldSpendCents === null
          ? 'Short even spending nothing'
          : `Today's $ · plan ${formatCentsCompact(Math.round(plannedCents / 12))}`,
    }),
  ]
}

/** An amount as the banner shows it: "$1.5M", "+$9K/yr" added a year, or "$6,725/mo" a month. */
export function formatKpiAmount(cents: number, per: Kpi['per']): string {
  if (per === 'year') return `${cents < 0 ? '−' : '+'}${formatCentsCompact(Math.abs(cents))}/yr`
  if (per === 'month') return `${formatCentsCompact(cents)}/mo`
  return formatCentsCompact(cents)
}

export interface KpiChange {
  /** How much the amount moved, when it's an amount. */
  delta: number | null
  /** What it said before, when words or the detail changed. */
  was: string | null
}

/** How a number moved since `before`, or null if it didn't. */
export function kpiChange(now: Kpi, before: Kpi | undefined): KpiChange | null {
  if (!before) return null
  const delta =
    now.amount !== null && before.amount !== null && now.amount !== before.amount
      ? now.amount - before.amount
      : null
  const nowWords = now.amount === null ? now.text : null
  const beforeWords = before.amount === null ? before.text : null
  const was =
    nowWords !== beforeWords
      ? (beforeWords ?? formatKpiAmount(before.amount ?? 0, before.per))
      : now.detail !== before.detail
        ? before.detail
        : null
  return delta === null && was === null ? null : { delta, was }
}

/** The changes in words, for screen readers: "Peak $13.2M, up $200K." */
export function describeChanges(now: Kpi[], before: Kpi[]): string {
  return now
    .map((k) => {
      const change = kpiChange(
        k,
        before.find((b) => b.key === k.key),
      )
      if (!change) return null
      const value = k.amount === null ? k.text : formatKpiAmount(k.amount, k.per)
      const moved =
        change.delta !== null
          ? `${change.delta > 0 ? 'up' : 'down'} ${formatCentsCompact(Math.abs(change.delta))}`
          : `was ${change.was}`
      return `${k.label} ${value}, ${moved}.`
    })
    .filter((text) => text !== null)
    .join(' ')
}
