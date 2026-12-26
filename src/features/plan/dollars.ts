import { toFutureCents, type Plan } from '@/engine'

/** Which dollars the projection is shown in: today's, or each year's own. */
export type Dollars = 'today' | 'future'

/**
 * Turns an amount in today's dollars, in the year you're this age, into the
 * dollars being shown. Something at the end of a year, like a balance or
 * the safety cushion it's measured against, belongs to the next age.
 */
export function shownAt(dollars: Dollars, plan: Pick<Plan, 'startAge' | 'inflationRate'>) {
  return (cents: number, age: number) =>
    dollars === 'future' ? toFutureCents(cents, age, plan) : cents
}
