import { useId } from 'react'

import type { YearRow } from '@/engine'
import { cn } from '@/lib/utils'
import { formatDollars } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { paycheckFor } from './paycheck'

interface PaycheckBreakdownProps {
  /** This year's row of the projection. */
  row: YearRow
  taxRate: number
}

/** This year's pay, from what you earn to what you live on: the bottom of the Income card. */
export function PaycheckBreakdown({ row, taxRate }: PaycheckBreakdownProps) {
  const titleId = useId()
  const { lines, overSavedCents } = paycheckFor(row, `Taxes, at ${fractionToInput(taxRate)}%`)
  const amount = (cents: number, minus: boolean) =>
    minus ? `−${formatDollars(cents)}` : formatDollars(cents)

  return (
    <section aria-labelledby={titleId} className="grid gap-3 border-t pt-4">
      <div className="grid gap-1">
        <h3 id={titleId} className="font-medium">
          Your paycheck this year
        </h3>
        <p className="text-sm text-muted-foreground">
          From what you earn to what you live on. Taxes use the rate in About you.
        </p>
      </div>
      <table className="w-full text-sm tabular-nums">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="pb-2 text-left font-medium">
              <span className="sr-only">Line</span>
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              Per month
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              Per year
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => {
            const minus = line.kind === 'minus'
            const total = line.kind === 'total'
            return (
              <tr key={line.label} className={cn(total && 'border-t font-medium')}>
                <th
                  scope="row"
                  className={cn('py-1.5 text-left', total ? 'font-medium' : 'font-normal')}
                >
                  {line.label}
                </th>
                <td className="py-1.5 text-right">{amount(line.monthCents, minus)}</td>
                <td className="py-1.5 text-right">{amount(line.yearCents, minus)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {row.employerContributionsCents > 0 && (
        <p className="text-sm text-muted-foreground">
          Your employer also adds {formatDollars(row.employerContributionsCents)} a year on top of
          your pay.
        </p>
      )}
      {overSavedCents > 0 && (
        <p className="text-sm text-muted-foreground">
          You save {formatDollars(overSavedCents)} more than your take-home pay this year; that
          comes out of your accounts.
        </p>
      )}
    </section>
  )
}
