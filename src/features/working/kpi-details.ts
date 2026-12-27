import {
  afterTaxCents,
  toFutureCents,
  type Plan,
  type Projection,
  type RetirementNeed,
  type YearRow,
} from '@/engine'
import { taxGroups } from '@/features/plan/tax-groups'
import { formatCentsCompact, formatDollars } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

export interface DetailRow {
  label: string
  value: string
  /** A total: drawn under a line, in full ink. */
  total?: boolean
}

/** What a headline number opens into: the figures behind it, and what it means. */
export interface KpiDetails {
  rows: DetailRow[]
  note: string
}

interface DetailInputs {
  plan: Plan
  /** In today's dollars. */
  projection: Projection
  /** The same projection in each year's own dollars. */
  shown: Projection
  /** From retirementNeed, in today's dollars. */
  need: RetirementNeed
  /** From spendableInRetirement: a year, in today's dollars. */
  couldSpendCents: number | null
  thisYear: number
}

const money = (cents: number) => formatCentsCompact(cents)
const perMonth = (yearlyCents: number) => `${formatDollars(Math.round(yearlyCents / 12))}/mo`
const saved = (row: YearRow) =>
  row.preTaxContributionsCents + row.postTaxContributionsCents + row.employerContributionsCents

/**
 * The details behind each headline number, by its key. Every amount is
 * labelled with its dollars: balances in the dollars of their year and
 * today's, spending in today's and then-dollars, so each can be read
 * either way.
 */
export function kpiDetails({
  plan,
  projection,
  shown,
  need,
  couldSpendCents,
  thisYear,
}: DetailInputs): Record<string, KpiDetails> {
  const { startAge, endAge } = plan
  const yearAt = (age: number) => thisYear + age - startAge
  const then = (cents: number, age: number) => toFutureCents(cents, age, plan)
  const retireAge = need.age
  const retires = plan.retirementAge <= endAge
  const assumes = `Assumes ${fractionToInput(projection.expectedReturn)}% a year before inflation, and ${fractionToInput(plan.inflationRate)}% inflation.`
  const plannedCents =
    plan.retirementSpendingCents ??
    projection.rows.find((row) => row.age === plan.retirementAge)?.livingCents ??
    0
  const targetCents = then(plan.targetEndingCents, endAge + 1)
  const needThen = need.cents === null ? null : then(need.cents, retireAge)
  const onPaceThen = then(need.onPaceCents, retireAge)
  const couldSpend =
    couldSpendCents !== null && Number.isFinite(couldSpendCents) ? couldSpendCents : null

  const details: Record<string, KpiDetails> = {}

  const byTax = projection.startByTaxCents
  details.today = {
    rows: [
      ...taxGroups
        .filter((g) => byTax[g.key] !== 0)
        .map((g) => ({ label: g.label, value: money(byTax[g.key]) })),
      { label: 'After tax, about', value: money(afterTaxCents(byTax, plan.taxRate)), total: true },
    ],
    note: "What your accounts hold now. 401(k) money is taxed as it comes out, so it's worth less than it shows. Your home isn't counted.",
  }

  if (retires) {
    details.need =
      needThen === null || need.cents === null
        ? {
            rows: [],
            note: 'No amount at retirement reaches your target: something before you retire, such as a year below your safety cushion, falls short whatever you have then.',
          }
        : {
            rows: [
              { label: `In ${yearAt(retireAge)} dollars`, value: money(needThen) },
              { label: "In today's dollars", value: money(need.cents) },
              { label: 'Pays for, today', value: perMonth(plannedCents) },
              {
                label: `The same, in ${yearAt(retireAge)}`,
                value: perMonth(then(plannedCents, retireAge)),
              },
              { label: 'For', value: `${endAge - retireAge + 1} years, to ${endAge}` },
              { label: 'Leaves at the end', value: money(targetCents) },
            ],
            note: `The least you could retire with and still pay for every year after, ${plan.floorCents > 0 ? 'never dropping below your safety cushion' : 'without running out'}. It counts income you'll have then, such as Social Security, other costs, experiences and the tax on 401(k) withdrawals. ${assumes}`,
          }

    // How today's balance grows into what you'll have, in the dollars of each year.
    const working = shown.rows.filter((row) => row.age < retireAge)
    const sum = (cents: (row: YearRow) => number) =>
      working.reduce((total, row) => total + cents(row), 0)
    const steps = [
      { label: 'Saved, with the match', cents: sum(saved) },
      { label: 'Unspent income', cents: sum((row) => Math.max(row.leftoverCents, 0)) },
      { label: 'Withdrawn', cents: -sum((row) => row.withdrawalsCents) },
      { label: 'Growth', cents: sum((row) => row.growthCents) },
    ].filter((step) => step.cents !== 0)
    const spare = needThen === null ? null : onPaceThen - needThen
    details.onPace = {
      rows: [
        { label: 'Today', value: money(shown.rows[0].startCents) },
        ...steps.map((step) => ({ label: step.label, value: signed(step.cents) })),
        { label: `In ${yearAt(retireAge)} dollars`, value: money(onPaceThen), total: true },
        { label: "In today's dollars", value: money(need.onPaceCents) },
        ...(spare === null
          ? []
          : [
              {
                label: spare >= 0 ? 'More than you need' : 'Short of your number',
                value: money(Math.abs(spare)),
              },
            ]),
      ],
      note: `What your savings and their growth come to by the time you retire, at ${retireAge}. ${assumes}`,
    }

    details.couldSpend =
      couldSpendCents === null
        ? {
            rows: [],
            note: 'Even spending nothing once retired, your plan falls short: a year before you retire is below your safety cushion, or the end is below your target.',
          }
        : couldSpend === null
          ? { rows: [], note: 'No limit: income you have once retired covers any spending.' }
          : {
              rows: [
                { label: "In today's dollars", value: perMonth(couldSpend) },
                {
                  label: `In ${yearAt(retireAge)}, when you retire`,
                  value: perMonth(then(couldSpend, retireAge)),
                },
                {
                  label: `In ${yearAt(endAge)}, at ${endAge}`,
                  value: perMonth(then(couldSpend, endAge)),
                },
                { label: 'You plan, today', value: perMonth(plannedCents), total: true },
                {
                  label: couldSpend >= plannedCents ? 'Room to spend more' : 'Over by',
                  value: perMonth(Math.abs(couldSpend - plannedCents)),
                },
              ],
              note: `The most you could spend each month once retired, after tax, and still last to ${endAge} and end at your target. Prices rise, so the same life costs more each year: the amounts above all buy the same. ${assumes}`,
            }
  }

  const { depletionAge, floorBreachAge } = shown.summary
  const from = retires ? retireAge : startAge
  const later = projection.rows.filter((row) => row.age >= from)
  const lowest = later.reduce((low, row) => (row.endCents < low.endCents ? row : low), later[0])
  const lowestThen = shown.rows.find((row) => row.age === lowest.age)?.endCents ?? 0
  details.runsOut =
    depletionAge === null
      ? {
          rows: [
            {
              label: retires ? 'Lowest once retired' : 'Lowest',
              value: `${money(lowestThen)} at ${lowest.age}`,
            },
            { label: "In today's dollars", value: money(lowest.endCents) },
            ...(floorBreachAge === null
              ? []
              : [{ label: 'Below your cushion from', value: `${floorBreachAge}` }]),
          ],
          note: `Your accounts last past ${endAge}. ${assumes}`,
        }
      : {
          rows: [
            { label: 'Runs out', value: `At ${depletionAge}, in ${yearAt(depletionAge)}` },
            { label: 'Years without money', value: `${endAge - depletionAge + 1}` },
            ...(couldSpend === null
              ? []
              : [{ label: 'Could spend instead, today', value: perMonth(couldSpend) }]),
          ],
          note: "From then on, the chart goes below zero: what you'd be short, and have to find elsewhere.",
        }

  const ending = shown.summary.endingCents
  const extra = couldSpend === null ? null : couldSpend - plannedCents
  details.ending = {
    rows: [
      { label: `At the end of ${yearAt(endAge)}`, value: money(ending) },
      { label: "In today's dollars", value: money(projection.summary.endingCents) },
      { label: 'Your target', value: money(targetCents) },
      ...(retires && extra !== null && extra > 0
        ? [{ label: 'Could spend instead', value: `+${perMonth(extra)} retired` }]
        : []),
    ],
    note:
      ending > targetCents
        ? "Money left at the end is money you never got to use. Die With Zero's point: spend it while you can enjoy it, on living or on experiences."
        : ending < targetCents
          ? "Short of your target: what you'd need to find elsewhere."
          : 'Right on your target.',
  }

  return details
}

/** "+$28K" or "−$68K". */
const signed = (cents: number) => `${cents < 0 ? '−' : '+'}${money(Math.abs(cents))}`
