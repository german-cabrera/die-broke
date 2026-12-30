import { Fragment, useEffect, useMemo, useRef, useState } from 'react'

import { RadioSwitch } from '@/components/radio-switch'
import { Button } from '@/components/ui/button'
import { useExperiences, usePlan, useSeasons } from '@/data'
import {
  inFutureDollars,
  retirementNeed,
  runProjection,
  spendableInRetirement,
  toFutureCents,
  type Plan,
  type Projection,
} from '@/engine'
import { formatCents, formatCentsCompact } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { chartPoints } from './chart-data'
import { ClimbChart, type Ghost } from './climb-chart'
import { shownAt, type Dollars } from './dollars'
import { EditPanel } from './edit-panel'
import { KpiBanner } from './kpi-banner'
import { kpiDetails } from './kpi-details'
import { describeChanges, planKpis } from './kpis'
import { PlanForms } from './plan-forms'
import { TaxBreakdown } from './tax-breakdown'
import { YearTable } from './year-table'

const dollarsOptions: { value: Dollars; label: string }[] = [
  { value: 'today', label: "Today's dollars" },
  { value: 'future', label: 'Future dollars' },
]

/**
 * A plan's projection, in today's dollars and in each year's own, your
 * number and the headline numbers. The searches run the projection about a
 * hundred times, so only when the plan changes.
 */
function usePlanView(plan: Plan | null | undefined, thisYear: number) {
  return useMemo(() => {
    if (!plan) return null
    const projection = runProjection(plan)
    const shown = inFutureDollars(projection, plan)
    const need = retirementNeed(plan)
    const todayCents = projection.rows[0].startCents
    const couldSpendCents = spendableInRetirement(plan)
    const inputs = { plan, projection, shown, need, couldSpendCents, thisYear }
    const kpis = planKpis({ ...inputs, todayCents })
    const details = kpiDetails(inputs)
    return { plan, projection, shown, need, todayCents, kpis, details }
  }, [plan, thisYear])
}

/**
 * The plan page, built around one question: do I have enough? The banner
 * sets your number against what you're on pace for, and each number opens
 * into its details. The chart is the climb to your number, with retirement
 * at a glance beside it, and a card shows how each year adds up; the table
 * below has every number behind it.
 *
 * Balances are in each year's own dollars, the amounts your statements will
 * show, so your number is one you can check against them. Spending is in
 * today's dollars, the only way to picture what it buys: it's entered that
 * way, with what it will take then shown as you type.
 */
export function PlanPage() {
  const plan = usePlan()
  const experiences = useExperiences()
  const seasons = useSeasons()
  const [tableDollars, setTableDollars] = useState<Dollars>('future')
  const [editing, setEditing] = useState(false)
  // The plan as it was when the editor last opened, to compare against.
  const [baseline, setBaseline] = useState<Plan | null>(null)
  const [panelTop, setPanelTop] = useState(0)
  const bannerRef = useRef<HTMLDivElement>(null)
  // Read once, like the plan's ages, so the years don't change mid-session.
  const [thisYear] = useState(() => new Date().getFullYear())

  const now = usePlanView(plan, thisYear)
  const before = usePlanView(baseline, thisYear)

  const points = useMemo(
    () =>
      now
        ? chartPoints(now.shown.rows, experiences ?? [], seasons ?? [], {
            floorCents: now.plan.floorCents,
            shownAt: shownAt('future', now.plan),
          })
        : [],
    [now, experiences, seasons],
  )
  const enough = useMemo(() => {
    if (!now || now.need.cents === null || now.plan.retirementAge > now.plan.endAge)
      return undefined
    const retiredAlready = now.need.age === now.plan.startAge
    const { plan } = now
    return {
      // A balance at the end of a year belongs to the next age.
      path: now.need.path.map((p) => ({
        age: p.age,
        cents: toFutureCents(p.cents, p.age + 1, plan),
      })),
      label: retiredAlready ? 'Just enough' : `Just enough to retire at ${now.need.age}`,
    }
  }, [now])
  const tableRows = useMemo(
    () => (tableDollars === 'future' ? now?.shown.rows : now?.projection.rows),
    [now, tableDollars],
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
      : `Safety cushion ${formatCentsCompact(now.plan.floorCents)} today, rising with inflation`

  return (
    // minmax(0, 1fr) columns, so a wide table scrolls inside its box instead of widening the page.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <KpiBanner
        ref={bannerRef}
        kpis={now?.kpis ?? null}
        before={before?.kpis ?? null}
        details={now?.details ?? {}}
        editing={editing}
        onEdit={openEditor}
        onDone={() => setEditing(false)}
        onHideChanges={() => setBaseline(null)}
      />

      {now && tableRows ? (
        <>
          <section aria-label="Your projection" className="rounded-xl border bg-card p-5 sm:p-6">
            <ClimbChart
              plan={now.plan}
              projection={now.shown}
              points={points}
              todayCents={now.todayCents}
              cushionLabel={cushionLabel}
              thisYear={thisYear}
              height="clamp(320px, 58vh, 680px)"
              ghost={ghost}
              enough={enough}
              actions={
                <p className="text-xs text-muted-foreground sm:text-right">
                  In each year's own dollars, as statements will show them,
                  <br className="hidden sm:inline" /> at {fractionToInput(now.plan.inflationRate)}%
                  inflation
                </p>
              }
            />
          </section>
          <section className="min-w-0 rounded-xl border bg-card p-5 sm:p-6">
            <YearTable
              plan={now.plan}
              rows={tableRows}
              dollars={tableDollars}
              thisYear={thisYear}
              actions={
                <div className="grid justify-items-start gap-1 sm:justify-items-end">
                  <RadioSwitch
                    legend="Show amounts in"
                    options={dollarsOptions}
                    value={tableDollars}
                    onChange={setTableDollars}
                  />
                  <p className="text-xs text-muted-foreground">
                    {tableDollars === 'future'
                      ? `As statements will read, at ${fractionToInput(now.plan.inflationRate)}% inflation`
                      : 'Inflation already taken out'}
                  </p>
                </div>
              }
            />
          </section>
          <section className="grid content-start items-start gap-6 rounded-xl border bg-card p-5 sm:p-6 lg:grid-cols-2 lg:gap-12">
            <TaxBreakdown byTax={now.projection.startByTaxCents} taxRate={now.plan.taxRate} />
            <Assumptions plan={now.plan} projection={now.projection} onEdit={openEditor} />
          </section>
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
        <PlanForms plan={plan} projection={now?.projection ?? null} futureDollars={{ thisYear }} />
      </EditPanel>
    </div>
  )
}

/** The inputs that move the projection most, so they can be checked at a glance. */
export function Assumptions({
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
