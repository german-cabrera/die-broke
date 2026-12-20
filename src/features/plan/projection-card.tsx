import { lazy, Suspense, useMemo } from 'react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { Experience } from '@/data'
import { runProjection, spendableEveryYear, spendableThisYear, type Plan } from '@/engine'

import { chartPoints } from './chart-data'
import { ProjectionSummary } from './projection-summary'
import { TaxBreakdown } from './tax-breakdown'
import { YearTable } from './year-table'

// Recharts is the largest library here, so the chart loads in its own file
// after the page, instead of making the first load wait for it.
const NetWorthChart = lazy(() =>
  import('./net-worth-chart').then((module) => ({ default: module.NetWorthChart })),
)

interface ProjectionCardProps {
  /** undefined while loading, null until there's a usable profile. */
  plan: Plan | null | undefined
  experiences: Experience[] | undefined
}

/** Where your plan is heading: headline numbers, the chart, and the table behind it. */
export function ProjectionCard({ plan, experiences }: ProjectionCardProps) {
  if (plan === undefined) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your projection</CardTitle>
        <CardDescription>
          In today's dollars, so inflation is already accounted for.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {plan === null ? (
          <p className="text-sm text-muted-foreground">
            Fill in About you below to see where your plan is heading.
          </p>
        ) : (
          <ProjectionBody plan={plan} experiences={experiences ?? []} />
        )}
      </CardContent>
    </Card>
  )
}

function ProjectionBody({ plan, experiences }: { plan: Plan; experiences: Experience[] }) {
  // The spendable searches run the projection a few dozen times; that's
  // quick, but there's no reason to repeat it on renders that don't change the plan.
  const projection = useMemo(() => runProjection(plan), [plan])
  const spendable = useMemo(
    () => ({ everyYear: spendableEveryYear(plan), thisYear: spendableThisYear(plan) }),
    [plan],
  )
  const points = useMemo(() => chartPoints(projection.rows, experiences), [projection, experiences])

  return (
    <>
      <ProjectionSummary plan={plan} projection={projection} spendable={spendable} />
      <TaxBreakdown byTax={projection.startByTaxCents} taxRate={plan.taxRate} />
      <Suspense fallback={<div className="h-72" />}>
        <NetWorthChart
          points={points}
          floorCents={plan.floorCents}
          peak={projection.summary.peak}
        />
      </Suspense>
      <YearTable rows={projection.rows} />
    </>
  )
}
