import type { Plan, Projection } from '@/engine'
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
  /** A yearly or monthly amount, or null for a balance. */
  per: 'year' | 'month' | null
}

interface KpiInputs {
  plan: Plan
  /** In the dollars being shown. */
  projection: Projection
  /** Today's total, before the first year. */
  todayCents: number
  /** From spendableEveryYear: always in today's dollars. */
  spendableCents: number | null
  /** Turns today's dollars at an age into the dollars being shown. */
  shownAt: (cents: number, age: number) => number
}

const kpi = (fields: Partial<Kpi> & Pick<Kpi, 'key' | 'label' | 'detail'>): Kpi => ({
  amount: null,
  text: '',
  warning: false,
  per: null,
  ...fields,
})

/** The banner's numbers: where you are, where you're heading, and what you could spend. */
export function planKpis({
  plan,
  projection,
  todayCents,
  spendableCents,
  shownAt,
}: KpiInputs): Kpi[] {
  const { peak, depletionAge, floorBreachAge, endingCents } = projection.summary
  const kpis = [
    kpi({ key: 'today', label: 'Today', amount: todayCents, detail: `Age ${plan.startAge}` }),
  ]

  // What you retire on: the balance at the end of your last working year.
  const lastWorking = projection.rows.find((row) => row.age === plan.retirementAge - 1)
  if (lastWorking) {
    kpis.push(
      kpi({
        key: 'retirement',
        label: 'At retirement',
        amount: lastWorking.endCents,
        detail: `Age ${plan.retirementAge}`,
      }),
    )
  }

  kpis.push(
    kpi({ key: 'peak', label: 'Peak', amount: peak.balanceCents, detail: `At ${peak.age}` }),
  )

  kpis.push(
    kpi({
      key: 'runsOut',
      label: 'Money runs out',
      text: depletionAge === null ? 'Never' : `At ${depletionAge}`,
      warning: depletionAge !== null,
      detail:
        floorBreachAge !== null && plan.floorCents > 0
          ? `Below your cushion from ${floorBreachAge}`
          : depletionAge === null
            ? `Lasts past ${plan.endAge}`
            : `Your plan ends at ${plan.endAge}`,
    }),
  )

  const targetCents = shownAt(plan.targetEndingCents, plan.endAge + 1)
  kpis.push(
    kpi({
      key: 'ending',
      label: `Left at ${plan.endAge}`,
      amount: endingCents,
      detail:
        endingCents >= targetCents
          ? `Target ${formatCentsCompact(targetCents)}`
          : `Short of your ${formatCentsCompact(targetCents)} target`,
    }),
  )

  const finite = spendableCents !== null && Number.isFinite(spendableCents)
  kpis.push(
    kpi({
      key: 'spendable',
      label: 'Spendable',
      amount: finite ? spendableCents : null,
      text: spendableCents === null ? '–' : 'No limit',
      warning: finite && spendableCents < 0,
      per: 'year',
      detail:
        finite && spendableCents < 0
          ? "Cut this, in today's dollars"
          : "More every year, in today's dollars",
    }),
  )
  return kpis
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
