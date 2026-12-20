import type { YearRow } from '@/engine'

export interface PaycheckLine {
  label: string
  yearCents: number
  /** Rounded to whole dollars; the month's totals come from rounded lines. */
  monthCents: number
  /** start: what you earn; minus: taken out; total: what's left at that point. */
  kind: 'start' | 'minus' | 'total'
}

export interface Paycheck {
  lines: PaycheckLine[]
  /** How much your savings exceed your take-home pay; that comes out of your accounts. */
  overSavedCents: number
}

const toMonth = (yearCents: number) => Math.round(yearCents / 12 / 100) * 100

/**
 * One year's pay, from gross to what you live on, using the numbers the
 * engine charged. Each column adds up on its own: the month's totals are
 * worked out from its rounded lines, not by dividing the year's.
 */
export function paycheckFor(row: YearRow, taxLabel: string): Paycheck {
  const items = {
    gross: row.incomeCents,
    preTax: row.preTaxContributionsCents,
    tax: row.incomeTaxCents,
    postTax: row.postTaxContributionsCents,
  }
  const month = {
    gross: toMonth(items.gross),
    preTax: toMonth(items.preTax),
    tax: toMonth(items.tax),
    postTax: toMonth(items.postTax),
  }
  const takeHome = items.gross - items.preTax - items.tax
  const takeHomeMonth = month.gross - month.preTax - month.tax
  const left = takeHome - items.postTax

  const lines: PaycheckLine[] = [
    { label: 'Gross pay', yearCents: items.gross, monthCents: month.gross, kind: 'start' },
  ]
  if (items.preTax > 0) {
    lines.push({
      label: '401(k) savings, before tax',
      yearCents: items.preTax,
      monthCents: month.preTax,
      kind: 'minus',
    })
  }
  lines.push(
    { label: taxLabel, yearCents: items.tax, monthCents: month.tax, kind: 'minus' },
    { label: 'Take-home pay', yearCents: takeHome, monthCents: takeHomeMonth, kind: 'total' },
  )
  if (items.postTax > 0) {
    lines.push({
      label: 'Savings into other accounts',
      yearCents: items.postTax,
      monthCents: month.postTax,
      kind: 'minus',
    })
  }
  lines.push({
    label: 'What you live on',
    yearCents: Math.max(left, 0),
    monthCents: Math.max(takeHomeMonth - month.postTax, 0),
    kind: 'total',
  })
  return { lines, overSavedCents: Math.max(-left, 0) }
}
