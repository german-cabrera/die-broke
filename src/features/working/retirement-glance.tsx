import { ArrowRightIcon, TriangleAlertIcon } from 'lucide-react'

import { inflationFactor, type Plan, type Projection } from '@/engine'
import { areaPath, linePath, scales } from '@/features/plan/chart-geometry'
import { formatCentsCompact } from '@/lib/money'
import { useElementSize } from '@/lib/use-element-size'
import { cn } from '@/lib/utils'

import { sources as sourceList, type Sources } from './climb'
import { linePathWhere, partsOf, partTotals, sourceBands, sourceKeys } from './climb-geometry'

const colorOf = Object.fromEntries(sourceList.map((s) => [s.key, s.color]))
const MINI_HEIGHT = 96
const pad = { left: 2, right: 2, top: 18, bottom: 4 }

interface RetirementGlanceProps {
  plan: Plan
  /** In each year's own dollars. */
  projection: Projection
  /** Where each year's balance came from, a year a row. */
  sources: Sources[]
  /** The balance that's just enough, from the start of retirement. */
  enough?: { age: number; cents: number }[]
  /** How many experiences are planned once you're retired. */
  experiences: number
  onShowAll: () => void
}

/**
 * Retirement at a glance, beside the climb: whether the money lasts, what's
 * left at the end, and a small chart of the retired years on a scale of its
 * own, so they're all there without squeezing the climb. It opens the
 * chart out to every year.
 */
export function RetirementGlance({
  plan,
  projection,
  sources,
  enough,
  experiences,
  onShowAll,
}: RetirementGlanceProps) {
  const { depletionAge, floorBreachAge, endingCents } = projection.summary
  const status =
    depletionAge !== null
      ? { text: `Runs out at ${depletionAge}`, warning: true }
      : floorBreachAge !== null
        ? { text: `Below your cushion at ${floorBreachAge}`, warning: true }
        : { text: 'Never runs out', warning: false }
  // What's left at the end of the plan, in what it would buy today.
  const todaysCents = Math.round(endingCents / inflationFactor(plan.endAge + 1, plan))

  return (
    <aside
      aria-label="Your retirement"
      className="grid content-start gap-3 self-start rounded-lg border bg-muted/30 p-4"
    >
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Retired {plan.retirementAge} to {plan.endAge}
      </p>
      <div className="grid gap-0.5 text-sm">
        <p
          className={cn(
            'flex items-center gap-1.5 text-base font-medium',
            status.warning && 'text-destructive',
          )}
        >
          {status.warning && <TriangleAlertIcon className="size-4" aria-hidden />}
          {status.text}
        </p>
        <p>
          <span className="font-medium tabular-nums">
            {formatCentsCompact(Math.abs(endingCents))}
          </span>{' '}
          {endingCents < 0 ? 'short' : 'left'} at {plan.endAge}
        </p>
        <p className="text-muted-foreground">
          About {formatCentsCompact(Math.abs(todaysCents))} in today's dollars
        </p>
        {experiences > 0 && (
          <p className="text-muted-foreground">
            {experiences} {experiences === 1 ? 'experience' : 'experiences'} planned
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onShowAll}
        className="grid gap-1.5 rounded-md border bg-card p-2 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <MiniChart plan={plan} projection={projection} sources={sources} enough={enough} />
        <span className="flex justify-between text-xs text-muted-foreground tabular-nums">
          <span>{plan.retirementAge}</span>
          <span>{plan.endAge}</span>
        </span>
        <span className="flex items-center gap-1 text-sm font-medium">
          Show all years to {plan.endAge}
          <ArrowRightIcon className="size-4" aria-hidden />
        </span>
      </button>
    </aside>
  )
}

/**
 * The retired years, from the balance you retire on to the end, as the
 * same bands and enough line as the climb, with the first and last balance
 * labelled.
 */
function MiniChart({
  plan,
  projection,
  sources,
  enough,
}: Omit<RetirementGlanceProps, 'experiences' | 'onShowAll'>) {
  const [measure, { width }] = useElementSize()
  // The year-end before you retire is the balance you retire on.
  const fromAge = plan.retirementAge - 1
  const first = projection.rows.findIndex((row) => row.age >= fromAge)
  const ages = projection.rows.slice(first).map((row) => row.age)
  const parts = partsOf(sources.slice(first))
  const keys = sourceKeys.filter((key) => parts[key].some((cents) => cents !== 0))
  const bands = sourceBands(parts, keys)
  const total = partTotals(parts)
  const path = enough?.filter((p) => p.age >= fromAge) ?? []

  const values = [0, ...bands.flatMap((b) => [...b.lower, ...b.upper]), ...path.map((p) => p.cents)]
  const view = {
    fromAge,
    toAge: Math.max(plan.endAge, fromAge + 1),
    minCents: Math.min(...values),
    maxCents: Math.max(...values, 1),
  }
  const plot = {
    left: pad.left,
    top: pad.top,
    width: Math.max(0, width - pad.left - pad.right),
    height: MINI_HEIGHT - pad.top - pad.bottom,
  }
  const scale = scales(view, plot)
  const xs = ages.map(scale.x)
  const last = ages.length - 1

  return (
    <div ref={measure} className="relative" style={{ height: MINI_HEIGHT }}>
      {width > 0 && ages.length > 1 && (
        <svg width={width} height={MINI_HEIGHT} className="absolute inset-0 block" aria-hidden>
          <line
            x1={plot.left}
            x2={plot.left + plot.width}
            y1={scale.y(0)}
            y2={scale.y(0)}
            stroke="var(--viz-axis)"
          />
          {bands.map((band) => (
            <path
              key={`${band.key}-area`}
              d={areaPath(xs, band.lower.map(scale.y), band.upper.map(scale.y))}
              fill={colorOf[band.key]}
              fillOpacity={0.16}
            />
          ))}
          {bands.map((band) => (
            <path
              key={`${band.key}-line`}
              d={linePathWhere(xs, band.upper.map(scale.y), band.drawn)}
              fill="none"
              stroke={colorOf[band.key]}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          ))}
          {path.length > 1 && (
            <path
              d={linePath(
                path.map((p) => scale.x(p.age)),
                path.map((p) => scale.y(p.cents)),
              )}
              fill="none"
              stroke="var(--foreground)"
              strokeOpacity={0.85}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          )}
          <g fill="var(--foreground)" fontSize={11}>
            <text x={xs[0]} y={Math.max(scale.y(total[0]) - 6, 11)}>
              {formatCentsCompact(total[0])}
            </text>
            <text x={xs[last]} y={Math.max(scale.y(total[last]) - 6, 11)} textAnchor="end">
              {formatCentsCompact(total[last])}
            </text>
          </g>
        </svg>
      )}
    </div>
  )
}
