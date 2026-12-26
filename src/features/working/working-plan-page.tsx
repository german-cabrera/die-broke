import { useEffect, useMemo, useRef, useState } from 'react'

import { RadioSwitch } from '@/components/radio-switch'
import { Button } from '@/components/ui/button'
import { useExperiences, usePlan } from '@/data'
import {
  inFutureDollars,
  retirementNeed,
  runProjection,
  spendableInRetirement,
  type Plan,
} from '@/engine'
import { chartPoints } from '@/features/plan/chart-data'
import { shownAt, type Dollars } from '@/features/plan/dollars'
import { EditPanel } from '@/features/plan/edit-panel'
import { KpiBanner } from '@/features/plan/kpi-banner'
import { describeChanges } from '@/features/plan/kpis'
import { PlanForms } from '@/features/plan/plan-forms'
import { Assumptions } from '@/features/plan/plan-page'
import type { Ghost } from '@/features/plan/scrub-chart'
import { TaxBreakdown } from '@/features/plan/tax-breakdown'
import { YearTable } from '@/features/plan/year-table'
import { formatCentsCompact } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { ScrubChart } from './scrub-chart'
import { retirementKpis } from './working-kpis'

const dollarsOptions: { value: Dollars; label: string }[] = [
  { value: 'today', label: "Today's dollars" },
  { value: 'future', label: 'Future dollars' },
]

/**
 * A plan's projection, your number and its headline numbers, all in today's
 * dollars. The searches run the projection about a hundred times, so only
 * when the plan changes.
 */
function usePlanView(plan: Plan | null | undefined) {
  return useMemo(() => {
    if (!plan) return null
    const projection = runProjection(plan)
    const need = retirementNeed(plan)
    const todayCents = projection.rows[0].startCents
    const kpis = retirementKpis({
      plan,
      projection,
      todayCents,
      need,
      couldSpendCents: spendableInRetirement(plan),
    })
    return { plan, projection, need, todayCents, kpis }
  }, [plan])
}

/**
 * The working copy of the plan page, built around one question: do I have
 * enough? Everything is in today's dollars, the only way to compare a number
 * decades away with your money now: the banner sets your number against
 * what you're on pace for, the chart draws the balance that's just enough,
 * and a card shows how each year adds up. Future dollars stay available in
 * the year table, to compare with statements.
 */
export function WorkingPlanPage() {
  const plan = usePlan()
  const experiences = useExperiences()
  // Only for the year table: everything else stays in today's dollars.
  const [tableDollars, setTableDollars] = useState<Dollars>('today')
  const [editing, setEditing] = useState(false)
  // The plan as it was when the editor last opened, to compare against.
  const [baseline, setBaseline] = useState<Plan | null>(null)
  const [panelTop, setPanelTop] = useState(0)
  const bannerRef = useRef<HTMLDivElement>(null)
  // Read once, like the plan's ages, so the years don't change mid-session.
  const [thisYear] = useState(() => new Date().getFullYear())

  const now = usePlanView(plan)
  const before = usePlanView(baseline)

  const points = useMemo(
    () =>
      now
        ? chartPoints(now.projection.rows, experiences ?? [], {
            floorCents: now.plan.floorCents,
            shownAt: shownAt('today', now.plan),
          })
        : [],
    [now, experiences],
  )
  const enough = useMemo(() => {
    if (!now || now.need.cents === null || now.plan.retirementAge > now.plan.endAge)
      return undefined
    const retiredAlready = now.need.age === now.plan.startAge
    return {
      path: now.need.path,
      label: retiredAlready ? 'Just enough' : `Just enough to retire at ${now.need.age}`,
    }
  }, [now])
  const tableRows = useMemo(
    () =>
      now && tableDollars === 'future'
        ? inFutureDollars(now.projection, now.plan).rows
        : now?.projection.rows,
    [now, tableDollars],
  )
  const today = useMemo(
    () =>
      now ? { balanceCents: now.todayCents, byTax: now.projection.startByTaxCents } : undefined,
    [now],
  )
  const ghost = useMemo((): Ghost | undefined => {
    if (!now || !before) return undefined
    const [was, is] = [before.projection.rows, now.projection.rows]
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

      {now && today && tableRows ? (
        <>
          <section aria-label="Your projection" className="rounded-xl border bg-card p-5 sm:p-6">
            <ScrubChart
              plan={now.plan}
              projection={now.projection}
              points={points}
              today={today}
              cushionLabel={cushionLabel}
              thisYear={thisYear}
              height="clamp(320px, 58vh, 680px)"
              ghost={ghost}
              enough={enough}
              actions={
                <p className="text-xs text-muted-foreground sm:text-right">
                  In today's dollars:
                  <br className="hidden sm:inline" /> inflation already taken out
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
        <PlanForms plan={plan} projection={now?.projection ?? null} />
      </EditPanel>
    </div>
  )
}
