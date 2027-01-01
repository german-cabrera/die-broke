import { useEffect, useMemo, useRef, useState } from 'react'

import {
  ArrowRightIcon,
  CompassIcon,
  LockKeyholeIcon,
  PencilIcon,
  Settings2Icon,
  TargetIcon,
} from 'lucide-react'

import { LogoMark } from '@/components/logo'
import { RadioSwitch } from '@/components/radio-switch'
import { SectionHeading } from '@/components/section-heading'
import { Button } from '@/components/ui/button'
import { useExperiences, usePlan, useSeasons } from '@/data'
import { toFutureCents, type Plan, type Projection } from '@/engine'
import { formatCents, formatCentsCompact } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { chartPoints } from './chart-data'
import { ClimbChart, type Ghost } from './climb-chart'
import { shownAt, type Dollars } from './dollars'
import { EditPanel } from './edit-panel'
import { KpiBanner } from './kpi-banner'
import { describeChanges } from './kpis'
import { planLevers } from './levers'
import { LeversCard } from './levers-card'
import { PlanForms } from './plan-forms'
import { TaxBreakdown } from './tax-breakdown'
import { usePlanView } from './use-plan-view'
import { YearTable } from './year-table'

const dollarsOptions: { value: Dollars; label: string }[] = [
  { value: 'today', label: "Today's dollars" },
  { value: 'future', label: 'Future dollars' },
]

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
  // A few hundred projections, about 10 ms: only when the plan changes.
  const levers = useMemo(() => (now ? planLevers(now.plan, now.projection) : null), [now])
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
          <section aria-label="Your projection" className="surface p-5 sm:p-6">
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
          {levers && <LeversCard levers={levers} />}
          <section className="min-w-0 surface p-5 sm:p-6">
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
          <section className="grid content-start items-start gap-6 surface p-5 sm:p-6 lg:grid-cols-2 lg:gap-12">
            <TaxBreakdown byTax={now.projection.startByTaxCents} taxRate={now.plan.taxRate} />
            <Assumptions plan={now.plan} projection={now.projection} onEdit={openEditor} />
          </section>
        </>
      ) : (
        <section className="relative mt-6 grid justify-items-center gap-5 overflow-hidden surface px-6 py-16 text-center sm:py-20">
          {/* A faint climb behind the welcome. */}
          <svg
            viewBox="0 0 400 120"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-1/2 w-full opacity-60 sm:block"
            aria-hidden
          >
            <defs>
              <linearGradient id="welcome-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--viz-growth)" stopOpacity="0.22" />
                <stop offset="1" stopColor="var(--viz-growth)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 112 C80 108 140 92 200 64 S300 8 330 8 S380 40 400 70 V120 H0 Z"
              fill="url(#welcome-fill)"
            />
            <path
              d="M0 112 C80 108 140 92 200 64 S300 8 330 8 S380 40 400 70"
              fill="none"
              stroke="var(--viz-growth)"
              strokeOpacity="0.5"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <LogoMark className="relative size-12" />
          <div className="relative grid gap-2">
            <h2 className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Spend your money on your life
            </h2>
            <p className="max-w-lg text-pretty text-muted-foreground">
              Find your number, what you could spend once you retire, and what each experience you
              want really costs. Add your birth date, accounts and income to begin.
            </p>
          </div>
          <Button size="lg" variant="brand" className="relative h-11 px-5" onClick={openEditor}>
            Start your plan
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
          <ul className="relative mt-4 grid gap-3 text-left text-sm sm:grid-cols-3">
            {(
              [
                [TargetIcon, 'Your number', "What you need when you retire, and if you're on pace"],
                [CompassIcon, 'Your life', 'Experiences placed in the seasons they fit'],
                [LockKeyholeIcon, 'Private', 'Saved in this browser, never sent anywhere'],
              ] as const
            ).map(([Icon, title, text]) => (
              <li key={title} className="flex max-w-60 gap-3 tile bg-card/60 p-3 backdrop-blur-sm">
                <Icon className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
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
    <section aria-label="Assumptions" className="grid content-start gap-3">
      <SectionHeading
        level={3}
        icon={Settings2Icon}
        title="Assumptions"
        actions={
          <Button variant="ghost" size="sm" className="mt-0.5" onClick={onEdit}>
            <PencilIcon data-icon="inline-start" />
            Edit
          </Button>
        }
      />
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 text-sm">
        {items.map(([label, value]) => (
          <div
            key={label}
            className="col-span-2 grid grid-cols-subgrid border-b border-dashed border-border py-1.5 last:border-b-0"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
