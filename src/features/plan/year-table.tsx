import { Table2Icon } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

import { SectionHeading } from '@/components/section-heading'
import { Button } from '@/components/ui/button'
import type { Plan, YearRow } from '@/engine'
import { formatDollars } from '@/lib/money'
import { cn } from '@/lib/utils'

import type { Dollars } from './dollars'
import { taxGroups } from './tax-groups'
import { calendarYear } from './year-facts'
import { yearGroups, yearsShown } from './year-rows'

interface Column {
  label: string
  value: (row: YearRow) => number
  /** The result the others add up to, set in bold. */
  total?: boolean
}

/**
 * The columns in three groups: the ones that add up to End, the money that
 * only moves between your pay and your accounts, and End split by how it's
 * taxed. Each group after the first starts with a rule.
 */
const columnGroups: { label: string; columns: Column[] }[] = [
  {
    label: 'How the year adds up',
    columns: [
      { label: 'Start', value: (row) => row.startCents },
      { label: 'Income', value: (row) => row.incomeCents },
      { label: 'Employer', value: (row) => row.employerContributionsCents },
      { label: 'Taxes', value: (row) => row.taxesCents },
      { label: 'Living', value: (row) => row.livingCents },
      { label: 'Other costs', value: (row) => row.spendingCents },
      { label: 'Experiences', value: (row) => row.experiencesCents },
      { label: 'Growth', value: (row) => row.growthCents },
      { label: 'End', value: (row) => row.endCents, total: true },
    ],
  },
  {
    label: 'Between pay and accounts',
    columns: [
      {
        label: 'Saved',
        value: (row) => row.preTaxContributionsCents + row.postTaxContributionsCents,
      },
      { label: 'Withdrawn', value: (row) => row.withdrawalsCents },
    ],
  },
  {
    label: "End, by how it's taxed",
    columns: taxGroups.map((group) => ({
      label: group.label,
      value: (row: YearRow) => row.endByTaxCents[group.key],
    })),
  },
]
const columnCount = 2 + columnGroups.reduce((n, group) => n + group.columns.length, 0)

/**
 * Backgrounds that cover what scrolls under the sticky cells: the card, and
 * the card with the faint shade the chart gives the retired years. A row's
 * own cells take its background, so its first column matches it.
 */
const rowShade = {
  working: 'bg-card hover:bg-[color-mix(in_oklab,var(--foreground)_6%,var(--card))]',
  retired:
    'bg-[color-mix(in_oklab,var(--foreground)_3.5%,var(--card))] hover:bg-[color-mix(in_oklab,var(--foreground)_8%,var(--card))]',
}

interface YearTableProps {
  plan: Plan
  rows: YearRow[]
  dollars: Dollars
  thisYear: number
  /** Controls shown beside the title. */
  actions?: ReactNode
}

/**
 * Every number behind the chart, one row per year: the chart's table view,
 * and a way to check the projection against a spreadsheet. It opens on the
 * years the climb shows, today through the first few retired years, and
 * shows all of them on request. Working and retired years are marked, the
 * retired ones shaded as on the chart. Ages stay in view as the table
 * scrolls sideways, and the headings as it scrolls down.
 */
export function YearTable({ plan, rows, dollars, thisYear, actions }: YearTableProps) {
  const [all, setAll] = useState(false)
  const id = useId()
  const firstCount = yearsShown(rows.length, plan)
  const shown = all ? rows : rows.slice(0, firstCount)
  const groups = yearGroups(shown, plan)
  const hidden = rows.length - firstCount
  const last = rows.at(-1)?.age

  return (
    <div className="grid min-w-0 gap-4 text-sm">
      <SectionHeading
        id={`${id}-title`}
        icon={Table2Icon}
        title="Year by year"
        description={
          <span className="text-xs">
            End = Start + Income + Employer − Taxes − Living − Other costs − Experiences + Growth.
            Saved and Withdrawn move money between your pay and your accounts, so they don't change
            End.
            {dollars === 'future' &&
              ' In future dollars, Growth includes inflation, as a statement would show it.'}
          </span>
        }
        actions={actions}
      />

      <div
        id={`${id}-table`}
        className={cn('overflow-auto rounded-xl border', all && 'max-h-[75vh]')}
      >
        <table
          aria-labelledby={`${id}-title`}
          className="w-full border-separate border-spacing-0 text-right whitespace-nowrap tabular-nums [&_tbody:last-child_tr:last-child>*]:border-b-0"
        >
          <thead className="sticky top-0 z-20 bg-card text-xs text-muted-foreground">
            <tr>
              <th
                scope="col"
                rowSpan={2}
                className="sticky left-0 z-10 border-b bg-card px-3 py-2 text-left align-bottom font-medium"
              >
                Age
              </th>
              <th
                scope="col"
                rowSpan={2}
                className="border-b px-2 py-2 text-left align-bottom font-medium"
              >
                Year
              </th>
              {columnGroups.map((group, i) => (
                <th
                  key={group.label}
                  scope="colgroup"
                  colSpan={group.columns.length}
                  className={cn(
                    'px-2 pt-2 pb-1 text-left font-normal whitespace-normal',
                    i > 0 && 'border-l',
                  )}
                >
                  {group.label}
                </th>
              ))}
            </tr>
            <tr>
              {columnGroups.flatMap((group, i) =>
                group.columns.map((column, j) => (
                  <th
                    key={column.label}
                    scope="col"
                    className={cn(
                      // Long headings wrap, so the columns are as narrow as their amounts.
                      'border-b px-2 pt-1 pb-2 align-bottom font-medium whitespace-normal',
                      i > 0 && j === 0 && 'border-l',
                      column.total && 'text-foreground',
                    )}
                  >
                    {column.label}
                  </th>
                )),
              )}
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.key}>
              <tr className={rowShade[group.key]}>
                <th
                  scope="rowgroup"
                  colSpan={columnCount}
                  className="border-b bg-inherit px-3 pt-4 pb-2 text-left text-xs font-medium text-muted-foreground"
                >
                  {/* Kept in view as the table scrolls sideways. */}
                  <span className="sticky left-3 inline-flex items-center gap-2">
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        group.key === 'working' ? 'bg-brand' : 'bg-experience',
                      )}
                      aria-hidden
                    />
                    {group.label}
                  </span>
                </th>
              </tr>
              {group.rows.map((row) => (
                <tr key={row.age} className={rowShade[group.key]}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-b bg-inherit px-3 py-1.5 text-left font-medium"
                  >
                    {row.age}
                  </th>
                  <td className="border-b px-2 py-1.5 text-left text-muted-foreground">
                    {calendarYear(row.age, plan.startAge, thisYear)}
                  </td>
                  {columnGroups.flatMap((columns, i) =>
                    columns.columns.map((column, j) => {
                      const cents = column.value(row)
                      return (
                        <td
                          key={column.label}
                          className={cn(
                            'border-b px-2 py-1.5',
                            i > 0 && j === 0 && 'border-l',
                            column.total && 'bg-brand/[0.05] font-semibold',
                            // Nothing that year: there, but out of the way.
                            cents === 0 && 'text-muted-foreground/60',
                            cents < 0 && 'text-destructive',
                          )}
                        >
                          {formatDollars(cents)}
                        </td>
                      )
                    }),
                  )}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      {hidden > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button
            variant="outline"
            size="sm"
            aria-expanded={all}
            aria-controls={`${id}-table`}
            onClick={() => setAll((open) => !open)}
          >
            {all ? 'Show fewer years' : `Show all ${rows.length} years, to ${last}`}
          </Button>
          <p className="text-xs text-muted-foreground">
            {all
              ? `${rows.length} years, ${rows[0].age} to ${last}`
              : `${firstCount} of ${rows.length} years, ${rows[0].age} to ${rows[firstCount - 1].age}`}
          </p>
        </div>
      )}
    </div>
  )
}
