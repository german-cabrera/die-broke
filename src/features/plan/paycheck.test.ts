import { describe, expect, it } from 'vitest'

import type { YearRow } from '@/engine'

import { paycheckFor } from './paycheck'

type Pay = Pick<
  YearRow,
  | 'incomeCents'
  | 'preTaxContributionsCents'
  | 'incomeTaxCents'
  | 'postTaxContributionsCents'
  | 'employerContributionsCents'
>

function row(pay: Pay): YearRow {
  return {
    age: 35,
    startCents: 0,
    taxesCents: pay.incomeTaxCents,
    livingCents: 0,
    spendingCents: 0,
    experiencesCents: 0,
    extraSpendingCents: 0,
    leftoverCents: 0,
    withdrawalsCents: 0,
    growthCents: 0,
    endCents: 0,
    accountEndCents: {},
    endByTaxCents: { preTax: 0, roth: 0, taxable: 0 },
    ...pay,
  }
}

const table = (pay: Pay) =>
  paycheckFor(row(pay), 'Taxes').lines.map(({ label, monthCents, yearCents }) => [
    label,
    monthCents,
    yearCents,
  ])

describe('paycheckFor', () => {
  it('runs from gross pay to what you live on, through 401(k), taxes and other savings', () => {
    // $90,000 salary, 10% into a 401(k), $12,000 a year into a brokerage, at
    // 22%: tax is 22% of $81,000 = $17,820, leaving $63,180 to take home and
    // $51,180 to live on.
    expect(
      table({
        incomeCents: 9_000_000,
        preTaxContributionsCents: 900_000,
        incomeTaxCents: 1_782_000,
        postTaxContributionsCents: 1_200_000,
        employerContributionsCents: 360_000,
      }),
    ).toEqual([
      ['Gross pay', 750_000, 9_000_000],
      ['401(k) savings, before tax', 75_000, 900_000],
      ['Taxes', 148_500, 1_782_000],
      ['Take-home pay', 526_500, 6_318_000],
      ['Savings into other accounts', 100_000, 1_200_000],
      ['What you live on', 426_500, 5_118_000],
    ])
  })

  it('leaves out savings lines there are none of', () => {
    expect(
      table({
        incomeCents: 6_000_000,
        preTaxContributionsCents: 0,
        incomeTaxCents: 1_200_000,
        postTaxContributionsCents: 0,
        employerContributionsCents: 0,
      }),
    ).toEqual([
      ['Gross pay', 500_000, 6_000_000],
      ['Taxes', 100_000, 1_200_000],
      ['Take-home pay', 400_000, 4_800_000],
      ['What you live on', 400_000, 4_800_000],
    ])
  })

  it('rounds each month to whole dollars and totals the rounded lines', () => {
    // $838.60 a month of pay rounds to $839 and $185.40 of tax to $185, so
    // the month shows $654 to take home: what the lines above it add up to,
    // not the $653 that a twelfth of the year rounds to.
    const [, , takeHome] = table({
      incomeCents: 1_006_320,
      preTaxContributionsCents: 0,
      incomeTaxCents: 222_480,
      postTaxContributionsCents: 0,
      employerContributionsCents: 0,
    })

    expect(takeHome).toEqual(['Take-home pay', 65_400, 783_840])
  })

  it('reports savings beyond take-home pay, which come out of your accounts', () => {
    const paycheck = paycheckFor(
      row({
        incomeCents: 3_000_000,
        preTaxContributionsCents: 0,
        incomeTaxCents: 600_000,
        postTaxContributionsCents: 3_000_000,
        employerContributionsCents: 0,
      }),
      'Taxes',
    )

    expect(paycheck.lines.at(-1)).toMatchObject({ label: 'What you live on', yearCents: 0 })
    expect(paycheck.overSavedCents).toBe(600_000)
  })
})
