import { useEffect, useMemo, useRef, useState } from 'react'

import { RadioSwitch } from '@/components/radio-switch'
import { Button } from '@/components/ui/button'
import { useExperiences, usePlan } from '@/data'
import {
  inFutureDollars,
  retirementNeed,
  runProjection,
  spendableInRetirement,
  toFutureCents,
  type Plan,
} from '@/engine'
import { chartPoints } from '@/features/plan/chart-data'
import { shownAt, type Dollars } from '@/features/plan/dollars'
import { EditPanel } from '@/features/plan/edit-panel'
import { describeChanges, planKpis } from '@/features/plan/kpis'
import { PlanForms } from '@/features/plan/plan-forms'
import { Assumptions } from '@/features/plan/plan-page'
import { ScrubChart, type Ghost } from '@/features/plan/scrub-chart'
import { TaxBreakdown } from '@/features/plan/tax-breakdown'
import { YearTable } from '@/features/plan/year-table'
import { formatCentsCompact } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { KpiBanner } from './kpi-banner'
import { kpiDetails } from './kpi-details'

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
 * The working copy of the plan page: each headline number opens into its
 * details, in today's dollars and the dollars of its year.
 *
 * Like the plan page, it's built around one question: do I have enough? The banner
 * sets your number against what you're on pace for, the chart draws the
 * balance that's just enough, and a card shows how each year adds up.
 *
 * Balances are in each year's own dollars, the amounts your statements will
 * show, so your number is one you can check against them. Spending is in
 * today's dollars, the only way to picture what it buys: it's entered that
 * way, with what it will take then shown as you type.
 */
export function WorkingPlanPage() {
  const plan = usePlan()
  const experiences = useExperiences()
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
        ? chartPoints(now.shown.rows, experiences ?? [], {
            floorCents: now.plan.floorCents,
            shownAt: shownAt('future', now.plan),
          })
        : [],
    [now, experiences],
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

      {now && today && tableRows ? (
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
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section className="min-w-0 rounded-xl border bg-card p-5">
              <YearTable
                rows={tableRows}
                dollars={tableDollars}
                actions={
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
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
        <PlanForms plan={plan} projection={now?.projection ?? null} futureDollars={{ thisYear }} />
      </EditPanel>
    </div>
  )
}
