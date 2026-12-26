import { lazy, Suspense, useId, useMemo, useState } from 'react'

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { Experience } from '@/data'
import {
  inFutureDollars,
  spendableEveryYear,
  spendableThisYear,
  type Plan,
  type Projection,
} from '@/engine'
import { formatCentsCompact } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { chartPoints } from './chart-data'
import { shownAt, type Dollars } from './dollars'
import { ProjectionSummary } from './projection-summary'
import { TaxBreakdown } from './tax-breakdown'
import { YearTable } from './year-table'

// Recharts is the largest library here, so the chart loads in its own file
// after the page, instead of making the first load wait for it.
const NetWorthChart = lazy(() =>
  import('./net-worth-chart').then((module) => ({ default: module.NetWorthChart })),
)

export interface ProjectionCardProps {
  /** undefined while loading, null until there's a usable profile. */
  plan: Plan | null | undefined
  /** runProjection(plan), run once by the page for every card that shows it. */
  projection: Projection | null | undefined
  experiences: Experience[] | undefined
}

/** Where your plan is heading: headline numbers, the chart, and the table behind it. */
export function ProjectionCard({ plan, projection, experiences }: ProjectionCardProps) {
  // Not saved: the page always opens in today's dollars.
  const [dollars, setDollars] = useState<Dollars>('today')
  if (plan === undefined || projection === undefined) return null
  const ready = plan !== null && projection !== null
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your projection</CardTitle>
        <CardDescription>
          {ready && dollars === 'future'
            ? `In future dollars: what each year's amounts will actually say, at ${fractionToInput(plan.inflationRate)}% inflation.`
            : "In today's dollars, so inflation is already accounted for."}
        </CardDescription>
        {ready && (
          <CardAction>
            <DollarsSwitch value={dollars} onChange={setDollars} />
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-6">
        {ready ? (
          <ProjectionBody
            plan={plan}
            projection={projection}
            experiences={experiences ?? []}
            dollars={dollars}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Fill in About you below to see where your plan is heading.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

const dollarsOptions: { value: Dollars; label: string }[] = [
  { value: 'today', label: "Today's dollars" },
  { value: 'future', label: 'Future dollars' },
]

/** Two radio buttons styled as one control, so arrow keys move between them. */
function DollarsSwitch({
  value,
  onChange,
}: {
  value: Dollars
  onChange: (value: Dollars) => void
}) {
  const name = useId()
  return (
    <fieldset className="inline-flex rounded-lg bg-muted p-[3px] text-sm">
      <legend className="sr-only">Show amounts in</legend>
      {dollarsOptions.map((option) => (
        <label
          key={option.value}
          className="cursor-pointer rounded-md border border-transparent px-2.5 py-0.5 font-medium whitespace-nowrap text-muted-foreground hover:text-foreground has-checked:border-input has-checked:bg-input/30 has-checked:text-foreground has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}

function ProjectionBody({
  plan,
  projection,
  experiences,
  dollars,
}: {
  plan: Plan
  projection: Projection
  experiences: Experience[]
  dollars: Dollars
}) {
  // The spendable searches run the projection a few dozen times; that's
  // quick, but there's no reason to repeat it on renders that don't change the plan.
  const spendable = useMemo(
    () => ({ everyYear: spendableEveryYear(plan), thisYear: spendableThisYear(plan) }),
    [plan],
  )
  const shown = useMemo(
    () => (dollars === 'future' ? inFutureDollars(projection, plan) : projection),
    [dollars, projection, plan],
  )
  const points = useMemo(
    () =>
      chartPoints(shown.rows, experiences, {
        floorCents: plan.floorCents,
        shownAt: shownAt(dollars, plan),
      }),
    [shown, experiences, plan, dollars],
  )
  const cushionLabel =
    plan.floorCents === 0
      ? undefined
      : dollars === 'future'
        ? 'Safety cushion, rising with inflation'
        : `Safety cushion ${formatCentsCompact(plan.floorCents)}`

  return (
    <>
      <ProjectionSummary plan={plan} projection={shown} spendable={spendable} dollars={dollars} />
      <TaxBreakdown byTax={projection.startByTaxCents} taxRate={plan.taxRate} />
      <Suspense fallback={<div className="h-72" />}>
        <NetWorthChart points={points} cushionLabel={cushionLabel} peak={shown.summary.peak} />
      </Suspense>
      <YearTable rows={shown.rows} dollars={dollars} />
    </>
  )
}
