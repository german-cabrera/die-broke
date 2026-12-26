import type { ReactNode } from 'react'

import type { YearRow } from '@/engine'
import { formatDollars } from '@/lib/money'

import type { Dollars } from './dollars'
import { taxGroups } from './tax-groups'

const columns: { label: string; value: (row: YearRow) => number }[] = [
  { label: 'Start', value: (row) => row.startCents },
  { label: 'Income', value: (row) => row.incomeCents },
  { label: 'Employer', value: (row) => row.employerContributionsCents },
  { label: 'Taxes', value: (row) => row.taxesCents },
  { label: 'Living', value: (row) => row.livingCents },
  { label: 'Other costs', value: (row) => row.spendingCents },
  { label: 'Experiences', value: (row) => row.experiencesCents },
  { label: 'Growth', value: (row) => row.growthCents },
  { label: 'End', value: (row) => row.endCents },
  // Moves between your pay and your accounts: they don't change End.
  {
    label: 'Saved',
    value: (row) => row.preTaxContributionsCents + row.postTaxContributionsCents,
  },
  { label: 'Withdrawn', value: (row) => row.withdrawalsCents },
  // End, split by how it's taxed.
  ...taxGroups.map((group) => ({
    label: group.label,
    value: (row: YearRow) => row.endByTaxCents[group.key],
  })),
]

/**
 * Every number behind the chart, one row per year: the chart's table view,
 * and a way to check the projection against a spreadsheet. Start through End
 * add up; Saved and Withdrawn only move money between your pay and your
 * accounts, and the last three columns split End by how it's taxed.
 */
export function YearTable({
  rows,
  dollars,
  actions,
}: {
  rows: YearRow[]
  dollars: Dollars
  /** Controls shown above the table once it's open. */
  actions?: ReactNode
}) {
  return (
    <details className="min-w-0 text-sm">
      <summary className="cursor-pointer text-muted-foreground">Year by year</summary>
      <p className="mt-2 text-xs text-muted-foreground">
        End = Start + Income + Employer − Taxes − Living − Other costs − Experiences + Growth. Saved
        and Withdrawn move money between your pay and your accounts, so they don't change End.
        {dollars === 'future' &&
          ' In future dollars, Growth includes inflation, as a statement would show it.'}
      </p>
      {actions && <div className="mt-3">{actions}</div>}
      <div className="mt-2 max-h-96 overflow-auto rounded-md border">
        <table className="w-full text-right whitespace-nowrap tabular-nums">
          <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Age
              </th>
              {columns.map((column) => (
                <th key={column.label} scope="col" className="px-3 py-2 font-medium">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row.age}>
                <th scope="row" className="px-3 py-1.5 text-left font-medium">
                  {row.age}
                </th>
                {columns.map((column) => (
                  <td key={column.label} className="px-3 py-1.5">
                    {formatDollars(column.value(row))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
