import { Fragment, useEffect, useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useExperiences, usePlan } from '@/data'
import {
  inFutureDollars,
  runProjection,
  spendableEveryYear,
  type Plan,
  type Projection,
} from '@/engine'
import { chartPoints } from '@/features/plan/chart-data'
import { shownAt, type Dollars } from '@/features/plan/dollars'
import { PlanForms } from '@/features/plan/plan-page'
import { TaxBreakdown } from '@/features/plan/tax-breakdown'
import { YearTable } from '@/features/plan/year-table'
import { formatCents, formatCentsCompact } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { EditPanel } from './edit-panel'
import { KpiBanner } from './kpi-banner'
import { describeChanges, planKpis } from './kpis'
import { RadioSwitch } from './radio-switch'
import { ScrubChart, type Ghost } from './scrub-chart'

const dollarsOptions: { value: Dollars; label: string }[] = [
  { value: 'today', label: "Today's dollars" },
  { value: 'future', label: 'Future dollars' },
]

/** A plan's projection, in the dollars shown, and its headline numbers. */
function usePlanView(plan: Plan | null | undefined, dollars: Dollars) {
  const projection = useMemo(() => (plan ? runProjection(plan) : null), [plan])
  // The spendable search runs the projection a few dozen times: only when the plan changes.
  const spendable = useMemo(() => (plan ? spendableEveryYear(plan) : null), [plan])
  return useMemo(() => {
    if (!plan || !projection) return null
    const shown = dollars === 'future' ? inFutureDollars(projection, plan) : projection
    const todayCents = projection.rows[0].startCents
    const kpis = planKpis({
      plan,
      projection: shown,
      todayCents,
      spendableCents: spendable,
      shownAt: shownAt(dollars, plan),
    })
    return { plan, projection, shown, todayCents, kpis }
  }, [plan, projection, spendable, dollars])
}

/**
 * The working copy of the plan page, laid out as a dashboard: headline
 * numbers pinned on top, the chart as the centerpiece, and the plan itself
 * in a panel that opens over it. While editing, the numbers show how far
 * each change moved them, and the chart keeps the line from before.
 */
export function WorkingPlanPage() {
  const plan = usePlan()
  const experiences = useExperiences()
  const [dollars, setDollars] = useState<Dollars>('today')
  const [editing, setEditing] = useState(false)
  // The plan as it was when the editor last opened, to compare against.
  const [baseline, setBaseline] = useState<Plan | null>(null)
  const [panelTop, setPanelTop] = useState(0)
  const bannerRef = useRef<HTMLDivElement>(null)
  // Read once, like the plan's ages, so the years don't change mid-session.
  const [thisYear] = useState(() => new Date().getFullYear())

  const now = usePlanView(plan, dollars)
  const before = usePlanView(baseline, dollars)

  const points = useMemo(
    () =>
      now
        ? chartPoints(now.shown.rows, experiences ?? [], {
            floorCents: now.plan.floorCents,
            shownAt: shownAt(dollars, now.plan),
          })
        : [],
    [now, experiences, dollars],
  )
  const today = useMemo(
    () =>
      now ? { balanceCents: now.todayCents, byTax: now.projection.startByTaxCents } : undefined,
    [now],
  )
  const ghost = useMemo((): Ghost | undefined => {
    if (!now || !before) return undefined
    const [was, is] = [before.shown.rows, now.shown.rows]
    const same =
      was.length === is.length &&
      was.every((row, i) => row.age === is[i].age && row.endCents === is[i].endCents)
    return same
      ? undefined
      : { ages: was.map((row) => row.age), totals: was.map((row) => row.endCents) }
  }, [now, before])

  // The panel opens just below the banner; keep it there if the banner resizes.
  useEffect(() => {
    const banner = bannerRef.current
    if (!editing || !banner) return
    const update = () => setPanelTop(Math.round(banner.getBoundingClientRect().bottom))
    const observer = new ResizeObserver(update)
    observer.observe(banner)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [editing])

  const openEditor = () => {
    const banner = bannerRef.current
    if (banner) {
      // Bring the banner to the top of the screen, where it stays while editing.
      const { top } = banner.getBoundingClientRect()
      if (top > 0) window.scrollBy({ top, behavior: 'instant' })
      setPanelTop(Math.round(banner.getBoundingClientRect().bottom))
    }
    setBaseline(plan ?? null)
    setEditing(true)
  }

  if (plan === undefined) return null
  const cushionLabel =
    !now || now.plan.floorCents === 0
      ? undefined
      : dollars === 'future'
        ? 'Safety cushion, rising with inflation'
        : `Safety cushion ${formatCentsCompact(now.plan.floorCents)}`

  return (
    // minmax(0, 1fr) columns, so a wide table scrolls inside its box instead of widening the page.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <KpiBanner
        ref={bannerRef}
        kpis={now?.kpis ?? null}
        before={before?.kpis ?? null}
        editing={editing}
        onEdit={openEditor}
        onDone={() => setEditing(false)}
        onHideChanges={() => setBaseline(null)}
      />

      {now && today ? (
        <>
          <section aria-label="Your projection" className="rounded-xl border bg-card p-5 sm:p-6">
            <ScrubChart
              plan={now.plan}
              projection={now.shown}
              points={points}
              today={today}
              cushionLabel={cushionLabel}
              thisYear={thisYear}
              height="clamp(320px, 58vh, 680px)"
              ghost={ghost}
              actions={
                <div className="grid justify-items-start gap-1 sm:justify-items-end">
                  <RadioSwitch
                    legend="Show amounts in"
                    options={dollarsOptions}
                    value={dollars}
                    onChange={setDollars}
                  />
                  <p className="text-xs text-muted-foreground">
                    {dollars === 'future'
                      ? `As statements will read, at ${fractionToInput(now.plan.inflationRate)}% inflation`
                      : 'Inflation already taken out'}
                  </p>
                </div>
              }
            />
          </section>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section className="min-w-0 rounded-xl border bg-card p-5">
              <YearTable rows={now.shown.rows} dollars={dollars} />
            </section>
            <section className="grid content-start gap-6 rounded-xl border bg-card p-5">
              <TaxBreakdown byTax={now.projection.startByTaxCents} taxRate={now.plan.taxRate} />
              <Assumptions plan={now.plan} projection={now.projection} onEdit={openEditor} />
            </section>
          </div>
        </>
      ) : (
        <section className="grid justify-items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
          <h2 className="font-heading text-xl font-semibold">Start your plan</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Add your birth date, accounts and income, and your projection appears here.
          </p>
          <Button size="lg" onClick={openEditor}>
            Start your plan
          </Button>
        </section>
      )}

      <EditPanel
        open={editing}
        onOpenChange={setEditing}
        top={panelTop}
        changes={now && before ? describeChanges(now.kpis, before.kpis) : ''}
      >
        <PlanForms plan={plan} projection={now?.projection ?? null} />
      </EditPanel>
    </div>
  )
}

/** The inputs that move the projection most, so they can be checked at a glance. */
function Assumptions({
  plan,
  projection,
  onEdit,
}: {
  plan: Plan
  projection: Projection
  onEdit: () => void
}) {
  const items: [string, string][] = [
    ['Return', `${fractionToInput(projection.expectedReturn)}% a year before inflation`],
    ['Inflation', `${fractionToInput(plan.inflationRate)}% a year`],
    ['Tax rate', `${fractionToInput(plan.taxRate)}%`],
    ['Retire at', String(plan.retirementAge)],
    [
      'Retirement spending',
      plan.retirementSpendingCents === null
        ? 'What you lived on before'
        : `${formatCents(Math.round(plan.retirementSpendingCents / 12))} a month`,
    ],
    ['Safety cushion', plan.floorCents > 0 ? formatCentsCompact(plan.floorCents) : 'None'],
  ]
  return (
    <section aria-label="Assumptions" className="grid gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-sm font-medium">Assumptions</h3>
        <Button variant="link" size="sm" className="h-auto p-0" onClick={onEdit}>
          Edit
        </Button>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        {items.map(([label, value]) => (
          <Fragment key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </Fragment>
        ))}
      </dl>
    </section>
  )
}
