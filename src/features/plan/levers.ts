import {
  earliestRetirementAge,
  spendableInRetirement,
  type Contribution,
  type Plan,
  type Projection,
} from '@/engine'
import { formatCentsCompact } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

/** How many ages to show either side of your retirement age. */
const SPREAD = 2
/** How far the returns lever moves every account's return. */
const RETURN_STEP = 0.01
/** The savings lever: a point more of your pay, or this much more a year when savings are fixed. */
const SAVE_MORE_PERCENT = 0.01
const SAVE_MORE_YEARLY_CENTS = 120_000

export interface AgeOption {
  age: number
  /**
   * The most you could spend a year once retired at this age, in today's
   * dollars: null if you'd run short even spending nothing, Infinity if
   * there's no limit.
   */
  couldSpendCents: number | null
}

export interface Lever {
  key: 'planned' | 'lowerReturns' | 'higherReturns' | 'saveMore'
  label: string
  /** What it assumes, in a few words. */
  detail: string
  /** The most you could spend a year once retired at your retirement age, as in AgeOption. */
  couldSpendCents: number | null
  /** The earliest you could retire on what you plan to spend; null if no age would do. */
  earliestAge: number | null
}

export interface PlanLevers {
  startAge: number
  endAge: number
  retirementAge: number
  /** What you plan to spend a year once retired, in today's dollars. */
  plannedCents: number
  /** Your retirement age and a few either side, youngest first. */
  ages: AgeOption[]
  /** The plan as it is first, then each change. */
  levers: Lever[]
}

/**
 * What moves your plan: what you could spend once retired if you retired a
 * little sooner or later, and the earliest you could retire on what you plan
 * to spend, as planned and with returns a point lower or higher or a little
 * more saved. null once you're retired, or if the plan ends first.
 *
 * Near a tipping point a year of work changes whether the money lasts, so
 * this shows what you could spend, which changes gradually, rather than
 * only whether it lasts.
 */
export function planLevers(plan: Plan, projection: Projection): PlanLevers | null {
  const { startAge, endAge, retirementAge } = plan
  if (retirementAge <= startAge || retirementAge > endAge) return null

  // A blank retirement spending keeps what you lived on before retiring:
  // fixed at what the plan has now, so every age is measured against it.
  const plannedCents =
    plan.retirementSpendingCents ??
    projection.rows.find((row) => row.age === retirementAge)?.livingCents ??
    0
  const ages = nearbyAges(startAge, endAge, retirementAge).map((age) => ({
    age,
    couldSpendCents: spendableInRetirement({ ...plan, retirementAge: age }),
  }))
  const lever = (key: Lever['key'], label: string, detail: string, changed: Plan): Lever => ({
    key,
    label,
    detail,
    couldSpendCents:
      changed === plan
        ? (ages.find((option) => option.age === retirementAge)?.couldSpendCents ?? null)
        : spendableInRetirement(changed),
    earliestAge: earliestRetirementAge(changed, plannedCents),
  })

  const average = projection.expectedReturn
  const saving = saveMore(plan)
  const levers = [
    lever('planned', 'As planned', `${fractionToInput(average)}% returns`, plan),
    lever(
      'lowerReturns',
      'Returns a point lower',
      `${fractionToInput(average - RETURN_STEP)}% a year`,
      withReturns(plan, -RETURN_STEP),
    ),
    lever(
      'higherReturns',
      'Returns a point higher',
      `${fractionToInput(average + RETURN_STEP)}% a year`,
      withReturns(plan, RETURN_STEP),
    ),
    ...(saving ? [lever('saveMore', saving.label, saving.detail, saving.plan)] : []),
  ]
  return { startAge, endAge, retirementAge, plannedCents, ages, levers }
}

/** Five ages around retirement where there's room, within the plan: now at the earliest. */
export function nearbyAges(startAge: number, endAge: number, retirementAge: number): number[] {
  const last = Math.min(endAge, Math.max(startAge, retirementAge - SPREAD) + 2 * SPREAD)
  const first = Math.max(startAge, last - 2 * SPREAD)
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
}

function withReturns(plan: Plan, change: number): Plan {
  return {
    ...plan,
    accounts: plan.accounts.map((a) => ({ ...a, expectedReturn: a.expectedReturn + change })),
  }
}

/**
 * Saving a little more until retirement: a point more of your pay into the
 * first account that takes a share of a current income, or else $100 a
 * month more into the first fixed savings still to come. null if you save
 * nothing that's still going.
 */
function saveMore(plan: Plan): { label: string; detail: string; plan: Plan } | null {
  const current = (endAge: number | null) => endAge === null || endAge >= plan.startAge
  const share = plan.contributions.find(
    (c) =>
      c.kind === 'percentOfIncome' &&
      plan.incomes.some((income) => income.id === c.incomeId && current(income.endAge)),
  )
  const fixed = plan.contributions.find((c) => c.kind === 'fixed' && current(c.endAge))
  const changed = share ?? fixed
  if (!changed) return null
  const more = (c: Contribution): Contribution =>
    c.kind === 'percentOfIncome'
      ? { ...c, percent: c.percent + SAVE_MORE_PERCENT }
      : { ...c, yearlyCents: c.yearlyCents + SAVE_MORE_YEARLY_CENTS }
  return {
    label: 'Saving a little more',
    detail: share
      ? `${fractionToInput(SAVE_MORE_PERCENT)}% more of your pay`
      : `${formatCentsCompact(SAVE_MORE_YEARLY_CENTS / 12)} more a month`,
    plan: {
      ...plan,
      contributions: plan.contributions.map((c) => (c === changed ? more(c) : c)),
    },
  }
}

/** A yearly amount a month, as the page shows it: rounded down, like the banner. */
export function monthly(cents: number): number {
  return Math.floor(cents / 12)
}

/** "now" or "at 55". */
export function retiringAt(age: number, startAge: number): string {
  return age === startAge ? 'now' : `at ${age}`
}

const years = (n: number) => (n === 1 ? 'a year' : `${n} years`)
const perMonth = (cents: number) => formatCentsCompact(monthly(cents))
const finite = (cents: number | null): cents is number => cents !== null && Number.isFinite(cents)

/**
 * The lever that matters most, in a sentence or two: how soon you could
 * retire on what you plan to spend, or how much later you'd need to, and
 * what a year of work adds.
 */
export function leverInsight(levers: PlanLevers): string[] {
  const { startAge, endAge, retirementAge: age, plannedCents, ages } = levers
  const earliest = levers.levers[0].earliestAge
  const at = (a: number) => ages.find((option) => option.age === a)?.couldSpendCents ?? null
  const here = at(age)
  const sentences: string[] = []

  if (earliest === null) {
    sentences.push(
      `No retirement age before ${endAge + 1} covers the ${perMonth(plannedCents)} a month you plan to spend.`,
    )
  } else if (earliest < age) {
    const spare = finite(here) ? here - plannedCents : null
    sentences.push(
      `You could retire ${retiringAt(earliest, startAge)} on what you plan to spend, ${years(age - earliest)} sooner` +
        (spare !== null && monthly(spare) > 0
          ? `, or retire at ${age} and spend ${perMonth(spare)} more a month.`
          : '.'),
    )
  } else if (earliest === age) {
    const sooner = at(age - 1)
    sentences.push(
      `${age} is the earliest you could retire on what you plan to spend` +
        (finite(sooner) ? `: a year sooner, you could spend ${perMonth(sooner)} a month.` : '.'),
    )
  } else {
    sentences.push(
      `To spend what you plan, you'd retire at ${earliest}, ${years(earliest - age)} later` +
        (finite(here) ? `. Retiring at ${age}, you could spend ${perMonth(here)} a month.` : '.'),
    )
  }

  const later = at(age + 1)
  if (finite(here) && finite(later) && monthly(later) > monthly(here)) {
    sentences.push(
      `Each year you work past ${age} adds about ${formatCentsCompact(monthly(later) - monthly(here))} a month to what you could spend.`,
    )
  }
  return sentences
}
