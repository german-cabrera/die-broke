import type { Plan, Projection, TaxTreatment, YearRow } from './types'

type Inflation = Pick<Plan, 'startAge' | 'inflationRate'>

/**
 * How many dollars in the year you're this age buy what one of today's
 * dollars buys: (1 + inflation) ^ years from now, so 1 this year. A balance
 * at the end of a year is in the next year's dollars: the end of age 36 is
 * the start of age 37.
 */
export function inflationFactor(age: number, plan: Inflation): number {
  return (1 + plan.inflationRate) ** (age - plan.startAge)
}

/** An amount in today's dollars, as it will be written in the year you're this age. */
export function toFutureCents(cents: number, age: number, plan: Inflation): number {
  return Math.round(cents * inflationFactor(age, plan))
}

/**
 * The projection restated in future dollars: each year's amounts as they'll
 * actually be written then, at the plan's inflation. Only for showing; the
 * engine works in today's dollars.
 *
 * A row's Start and the year's flows are in that year's dollars, and its
 * End, a year later, in the next year's, so each Start still equals the year
 * before's End. Growth is whatever makes the row add up: the growth you'd
 * see on a statement, inflation included, so cash earning 0% shows none. End
 * is the sum of its tax groups. The peak and ending balance are found again
 * in future dollars, where the peak usually comes later. When the money runs
 * out, or falls below the safety cushion, is the same in either.
 */
export function inFutureDollars(projection: Projection, plan: Inflation): Projection {
  const rows = projection.rows.map((row) => futureRow(row, plan))
  let peak = { age: rows[0].age, balanceCents: rows[0].endCents }
  for (const row of rows) {
    if (row.endCents > peak.balanceCents) peak = { age: row.age, balanceCents: row.endCents }
  }
  return {
    ...projection,
    rows,
    summary: { ...projection.summary, peak, endingCents: rows[rows.length - 1].endCents },
  }
}

function futureRow(row: YearRow, plan: Inflation): YearRow {
  const future = (cents: number) => toFutureCents(cents, row.age, plan)
  const futureEnd = (cents: number) => toFutureCents(cents, row.age + 1, plan)
  const endByTaxCents: Record<TaxTreatment, number> = {
    preTax: futureEnd(row.endByTaxCents.preTax),
    roth: futureEnd(row.endByTaxCents.roth),
    taxable: futureEnd(row.endByTaxCents.taxable),
  }
  const endCents = endByTaxCents.preTax + endByTaxCents.roth + endByTaxCents.taxable
  const amounts = {
    startCents: future(row.startCents),
    incomeCents: future(row.incomeCents),
    preTaxContributionsCents: future(row.preTaxContributionsCents),
    postTaxContributionsCents: future(row.postTaxContributionsCents),
    employerContributionsCents: future(row.employerContributionsCents),
    taxesCents: future(row.taxesCents),
    incomeTaxCents: future(row.incomeTaxCents),
    livingCents: future(row.livingCents),
    spendingCents: future(row.spendingCents),
    experiencesCents: future(row.experiencesCents),
    extraSpendingCents: future(row.extraSpendingCents),
    leftoverCents: future(row.leftoverCents),
    withdrawalsCents: future(row.withdrawalsCents),
  }
  // Whatever makes the row add up, as it does in today's dollars.
  const growthCents =
    endCents -
    amounts.startCents -
    amounts.incomeCents -
    amounts.employerContributionsCents +
    amounts.taxesCents +
    amounts.livingCents +
    amounts.spendingCents +
    amounts.experiencesCents +
    amounts.extraSpendingCents
  return {
    age: row.age,
    ...amounts,
    growthCents,
    endCents,
    accountEndCents: Object.fromEntries(
      Object.entries(row.accountEndCents).map(([id, cents]) => [id, futureEnd(cents)]),
    ),
    endByTaxCents,
  }
}
