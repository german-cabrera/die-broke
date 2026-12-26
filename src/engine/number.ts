import { runProjection } from './projection'
import type { Plan, Projection } from './types'

export interface RetirementNeed {
  /** When it's measured: the start of retirement, or now if you're retired already. */
  age: number
  /** The least you need then, in today's dollars; null if no amount is enough. */
  cents: number | null
  /** What you're on pace to have then. */
  onPaceCents: number
  /**
   * With exactly that much: the balance at the end of each year from the
   * year before retirement on, ending at your target. Empty when cents is null.
   */
  path: { age: number; cents: number }[]
}

/**
 * Your number: the least you need when you retire, in today's dollars, for
 * every retired year to end at or above the safety cushion and the plan to
 * end at or above the target.
 *
 * It sets the total at the start of retirement, in the same mix of
 * accounts you're on pace for, and searches for the smallest that works,
 * to the cent. Everything before retirement stays as planned; retirement
 * spending, incomes such as Social Security, other costs and experiences
 * after it all count, and so does tax on 401k withdrawals. Like spendable,
 * it assumes every account earns its expected return every year.
 */
export function retirementNeed(plan: Plan): RetirementNeed {
  const age = Math.max(plan.retirementAge, plan.startAge)
  const planned = runProjection(plan)
  const onPaceCents =
    planned.rows.find((row) => row.age === age)?.startCents ?? planned.summary.endingCents

  const withBalance = (cents: number) => runProjection(plan, { balanceAtRetirementCents: cents })
  const enough = ({ rows, summary }: Projection) =>
    rows.every((row) => row.age < age || row.endCents >= plan.floorCents) &&
    summary.endingCents >= plan.targetEndingCents
  const works = (cents: number) => enough(withBalance(cents))

  let cents: number | null = null
  if (works(0)) {
    cents = 0
  } else {
    let high = Math.max(onPaceCents, 10_000_000)
    for (let i = 0; i < 30 && !works(high); i++) high *= 2
    if (works(high)) cents = smallestBetween(works, 0, high)
  }
  if (cents === null) return { age, cents, onPaceCents, path: [] }

  const retired = withBalance(cents).rows.filter((row) => row.age >= age)
  const path = [
    ...(age > plan.startAge ? [{ age: age - 1, cents }] : []),
    ...retired.map((row) => ({ age: row.age, cents: row.endCents })),
  ]
  return { age, cents, onPaceCents, path }
}

/** Binary search between low, which fails, and high, which passes: the smallest whole number of cents that passes. */
function smallestBetween(passes: (cents: number) => boolean, low: number, high: number): number {
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (passes(middle)) high = middle
    else low = middle
  }
  return high
}
