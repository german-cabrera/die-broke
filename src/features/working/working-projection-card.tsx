import { useMemo, useState } from 'react'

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
import { chartPoints } from '@/features/plan/chart-data'
import { shownAt, type Dollars } from '@/features/plan/dollars'
import type { ProjectionCardProps } from '@/features/plan/projection-card'
import { ProjectionSummary } from '@/features/plan/projection-summary'
import { TaxBreakdown } from '@/features/plan/tax-breakdown'
import { YearTable } from '@/features/plan/year-table'
import { formatCentsCompact } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { RadioSwitch } from './radio-switch'
import { ScrubChart } from './scrub-chart'

const dollarsOptions: { value: Dollars; label: string }[] = [
  { value: 'today', label: "Today's dollars" },
  { value: 'future', label: 'Future dollars' },
]

/**
 * The working copy of the projection card: the scrubbable chart leads, with
 * the headline numbers, tax split and table from the current card below it.
 */
export function WorkingProjectionCard({ plan, projection, experiences }: ProjectionCardProps) {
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
            <RadioSwitch
              legend="Show amounts in"
              options={dollarsOptions}
              value={dollars}
              onChange={setDollars}
            />
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-6">
        {ready ? (
          <WorkingBody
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

function WorkingBody({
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
  const today = useMemo(
    () => ({ balanceCents: projection.rows[0].startCents, byTax: projection.startByTaxCents }),
    [projection],
  )
  // Read once, like the plan's ages, so the years don't change under you mid-session.
  const [thisYear] = useState(() => new Date().getFullYear())
  const cushionLabel =
    plan.floorCents === 0
      ? undefined
      : dollars === 'future'
        ? 'Safety cushion, rising with inflation'
        : `Safety cushion ${formatCentsCompact(plan.floorCents)}`

  return (
    <>
      <ScrubChart
        plan={plan}
        projection={shown}
        points={points}
        today={today}
        cushionLabel={cushionLabel}
        thisYear={thisYear}
      />
      <ProjectionSummary plan={plan} projection={shown} spendable={spendable} dollars={dollars} />
      <TaxBreakdown byTax={projection.startByTaxCents} taxRate={plan.taxRate} />
      <YearTable rows={shown.rows} dollars={dollars} />
    </>
  )
}
