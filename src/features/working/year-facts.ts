import type { Plan, ProjectionSummary, YearRow } from '@/engine'

type Ages = Pick<Plan, 'startAge' | 'retirementAge' | 'endAge'>

export type RangeKey = 'decade' | 'working' | 'retired' | 'all'

export interface ChartRange {
  key: RangeKey
  label: string
  fromAge: number
  toAge: number
}

/**
 * The stretches of life the chart can zoom to, leaving out any that would
 * show only a year or two. Retirement starts at the end of your last working
 * year, with the balance you retire on.
 */
export function chartRanges({ startAge, retirementAge, endAge }: Ages): ChartRange[] {
  const ranges: ChartRange[] = []
  if (endAge - startAge > 12) {
    ranges.push({ key: 'decade', label: '10 years', fromAge: startAge, toAge: startAge + 10 })
  }
  if (retirementAge - 1 - startAge >= 2 && retirementAge < endAge) {
    ranges.push({ key: 'working', label: 'Working', fromAge: startAge, toAge: retirementAge - 1 })
  }
  if (retirementAge > startAge && endAge - retirementAge >= 2) {
    ranges.push({ key: 'retired', label: 'Retired', fromAge: retirementAge - 1, toAge: endAge })
  }
  ranges.push({ key: 'all', label: 'Lifetime', fromAge: startAge, toAge: endAge })
  return ranges
}

/** The calendar year you're an age, counting this year as the year you're your current age. */
export function calendarYear(age: number, startAge: number, thisYear: number): number {
  return thisYear + age - startAge
}

export interface Fact {
  label: string
  cents: number
}

/** Where a year's money came from and went, leaving out what's zero. */
export function yearFacts(row: YearRow): Fact[] {
  const saved =
    row.preTaxContributionsCents + row.postTaxContributionsCents + row.employerContributionsCents
  return [
    { label: 'Income', cents: row.incomeCents },
    { label: 'Taxes', cents: row.taxesCents },
    { label: 'Lived on', cents: row.livingCents },
    { label: 'Saved', cents: saved },
    { label: 'Withdrawn', cents: row.withdrawalsCents },
    { label: 'Other costs', cents: row.spendingCents },
    { label: 'Experiences', cents: row.experiencesCents },
    { label: 'Growth', cents: row.growthCents },
  ].filter((fact) => fact.cents !== 0)
}

export interface YearEvent {
  text: string
  warning: boolean
}

/** What happens at an age that's worth calling out. */
export function yearEvents(
  age: number,
  plan: Ages & Pick<Plan, 'floorCents'>,
  summary: ProjectionSummary,
): YearEvent[] {
  const events: YearEvent[] = []
  const add = (text: string, warning = false) => events.push({ text, warning })
  if (age === plan.retirementAge && age > plan.startAge) add('You retire')
  if (age === summary.peak.age) add('Peak')
  if (age === summary.depletionAge) add('Money runs out', true)
  else if (age === summary.floorBreachAge && plan.floorCents > 0) {
    add('Below your safety cushion', true)
  }
  if (age === plan.endAge) add('Plan ends')
  return events
}
