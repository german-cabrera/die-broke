import { CircleCheckIcon, TriangleAlertIcon } from 'lucide-react'
import { useId } from 'react'

import { inflationFactor, type Plan, type Projection } from '@/engine'
import { formatCentsCompact } from '@/lib/money'
import { useElementSize } from '@/lib/use-element-size'
import { cn } from '@/lib/utils'

import { ageTicks, areaPath, linePath, margin, niceTicks, scales } from './chart-geometry'
import { sources as sourceList, type Sources } from './climb'
import { linePathWhere, partsOf, sourceBands, sourceKeys } from './climb-geometry'
import { calendarYear } from './year-facts'

const colorOf = Object.fromEntries(sourceList.map((s) => [s.key, s.color]))
const ink = { primary: 'var(--foreground)', secondary: 'var(--muted-foreground)' }
/**
 * The same top and bottom as the climb, so the two plots share a baseline
 * and a row of ages; the amounts go on the right, away from the climb's.
 */
const pad = { top: margin.top, bottom: margin.bottom, left: 20, right: 48 }
/** The least room between the ages at the ends and the ones between them. */
const END_TICK_GAP = 44

interface RetirementSummaryProps {
  plan: Plan
  /** In each year's own dollars. */
  projection: Projection
  /** How many experiences are planned once you're retired. */
  experiences: number
  className?: string
}

/**
 * Retirement in a line or two, set out like the readout beside it: whether
 * the money lasts, and what's left at the end, in the dollars of that year
 * and in today's.
 */
export function RetirementSummary({
  plan,
  projection,
  experiences,
  className,
}: RetirementSummaryProps) {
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
    <div className={cn('grid content-start gap-1', className)}>
      <p className="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">
          Retired {plan.retirementAge} to {plan.endAge}
        </span>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-px text-xs font-medium',
            status.warning ? 'bg-destructive/15 text-destructive' : 'bg-positive/15 text-positive',
          )}
        >
          {status.warning ? (
            <TriangleAlertIcon className="size-3" aria-hidden />
          ) : (
            <CircleCheckIcon className="size-3" aria-hidden />
          )}
          {status.text}
        </span>
      </p>
      <p className="bg-gradient-to-b from-foreground to-foreground/65 bg-clip-text font-heading text-3xl font-semibold tracking-tight text-transparent tabular-nums">
        {formatCentsCompact(endingCents)}
      </p>
      <p className="text-sm text-muted-foreground">
        {endingCents < 0 ? 'Short' : 'Left'} at {plan.endAge}, about{' '}
        {formatCentsCompact(Math.abs(todaysCents))} in today's dollars
      </p>
      {experiences > 0 && (
        <p className="text-sm text-muted-foreground">
          {experiences} {experiences === 1 ? 'experience' : 'experiences'} planned
        </p>
      )}
    </div>
  )
}

interface RetirementChartProps {
  plan: Plan
  /** In each year's own dollars. */
  projection: Projection
  /** Where each year's balance came from, a year a row. */
  sources: Sources[]
  /** The balance that's just enough, from the start of retirement. */
  enough?: { age: number; cents: number }[]
  thisYear: number
  /** Opens the climb out to every year. The button for it is beside the chart. */
  onShowAll: () => void
  className?: string
}

/**
 * The retired years, from the balance you retire on to the end, as the
 * same bands and enough line as the climb, on a scale of their own. It
 * takes the height of the row it's in, so beside the climb it shares its
 * baseline and its row of ages; the scale is on the right, so each chart's
 * amounts sit on its own outer edge. Clicking it opens all the years.
 */
export function RetirementChart({
  plan,
  projection,
  sources,
  enough,
  thisYear,
  onShowAll,
  className,
}: RetirementChartProps) {
  const [measure, { width, height }] = useElementSize()
  const id = useId()
  // The year-end before you retire is the balance you retire on.
  const fromAge = plan.retirementAge - 1
  const toAge = Math.max(plan.endAge, fromAge + 1)
  const first = projection.rows.findIndex((row) => row.age >= fromAge)
  const ages = projection.rows.slice(first).map((row) => row.age)
  const parts = partsOf(sources.slice(first))
  const keys = sourceKeys.filter((key) => parts[key].some((cents) => cents !== 0))
  const bands = sourceBands(parts, keys)
  const path = enough?.filter((p) => p.age >= fromAge) ?? []

  const values = [...bands.flatMap((b) => [...b.lower, ...b.upper]), ...path.map((p) => p.cents)]
  const y = niceTicks(Math.min(0, ...values), Math.max(0, ...values))
  const plot = {
    left: pad.left,
    top: pad.top,
    width: Math.max(0, width - pad.left - pad.right),
    height: Math.max(0, height - pad.top - pad.bottom),
  }
  const scale = scales({ fromAge, toAge, minCents: y.min, maxCents: y.max }, plot)
  const xs = ages.map(scale.x)
  const bottom = plot.top + plot.height
  const right = plot.left + plot.width
  // The first and last retired ages, and round ones between with room to spare.
  const xTicks = [
    plan.retirementAge,
    ...ageTicks(fromAge, toAge, plot.width).filter(
      (age) =>
        Math.abs(scale.x(age) - scale.x(plan.retirementAge)) >= END_TICK_GAP &&
        Math.abs(scale.x(age) - scale.x(plan.endAge)) >= END_TICK_GAP,
    ),
    plan.endAge,
  ]
  const drawn = width > 0 && plot.height > 0 && ages.length > 1

  return (
    // A shortcut for the pointer: the button beside the chart does the same.
    <div
      ref={measure}
      onClick={onShowAll}
      title={`Show all years to ${plan.endAge}`}
      className={cn('group relative h-52 cursor-pointer lg:h-auto', className)}
    >
      {drawn && (
        <svg width={width} height={height} className="absolute inset-0 block" aria-hidden>
          <defs>
            {bands.map((band) => (
              <linearGradient key={band.key} id={`${id}-${band.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={colorOf[band.key]} stopOpacity={0.34} />
                <stop offset="1" stopColor={colorOf[band.key]} stopOpacity={0.04} />
              </linearGradient>
            ))}
          </defs>
          {/* Shaded like the retired years on the climb, and a little more on hover. */}
          <rect
            x={plot.left}
            y={plot.top}
            width={plot.width}
            height={plot.height}
            fill={ink.primary}
            className="opacity-[0.035] transition-opacity group-hover:opacity-[0.07]"
          />
          {y.ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={plot.left}
                x2={right}
                y1={scale.y(tick)}
                y2={scale.y(tick)}
                stroke={tick === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'}
              />
              <text x={right + 8} y={scale.y(tick) + 4} fill={ink.secondary} fontSize={12}>
                {formatCentsCompact(tick, { always: true })}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <g key={tick} fill={ink.secondary} textAnchor="middle">
              <text x={scale.x(tick)} y={bottom + 18} fontSize={12}>
                {tick}
              </text>
              <text x={scale.x(tick)} y={bottom + 32} fontSize={10.5} fillOpacity={0.7}>
                {calendarYear(tick, plan.startAge, thisYear)}
              </text>
            </g>
          ))}
          {bands.map((band) => (
            <path
              key={`${band.key}-area`}
              d={areaPath(xs, band.lower.map(scale.y), band.upper.map(scale.y))}
              fill={`url(#${id}-${band.key})`}
            />
          ))}
          {bands.map((band) => (
            <path
              key={`${band.key}-line`}
              d={linePathWhere(xs, band.upper.map(scale.y), band.drawn)}
              fill="none"
              stroke={colorOf[band.key]}
              strokeWidth={2}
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
              stroke={ink.primary}
              strokeOpacity={0.85}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          )}
        </svg>
      )}
    </div>
  )
}
