import { TriangleAlertIcon } from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'

import { RadioSwitch } from '@/components/radio-switch'
import { toFutureCents, type Plan, type Projection, type TaxTreatment } from '@/engine'
import { formatCentsCompact, formatDollars } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'
import { useElementSize } from '@/lib/use-element-size'
import { useTweened } from '@/lib/use-tweened'

import type { ChartPoint } from '@/features/plan/chart-data'
import {
  ageTicks,
  areaPath,
  linePath,
  mixFrames,
  plotArea,
  scales,
  stackBands,
  targetFrame,
  totals,
} from '@/features/plan/chart-geometry'
import type { Ghost } from '@/features/plan/scrub-chart'
import { taxGroups } from '@/features/plan/tax-groups'
import { calendarYear, chartRanges, yearEvents, type RangeKey } from '@/features/plan/year-facts'

import { YearCard } from './year-card'

/** The narrowest plot that has room for the year card beside the cursor. */
const CARD_BESIDE_MIN_WIDTH = 640
const CARD_WIDTH = 288
/** Pixels of sideways trackpad scrolling that move the chart by one year. */
const WHEEL_STEP = 24
const keySteps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -5,
  PageUp: 5,
}
const ink = { primary: 'var(--foreground)', secondary: 'var(--muted-foreground)' }
const colorOf = Object.fromEntries(taxGroups.map((g) => [g.key, g.color])) as Record<
  TaxTreatment,
  string
>

interface ScrubChartProps {
  plan: Plan
  /** In the dollars being shown. */
  projection: Projection
  points: ChartPoint[]
  /** Today's balances, before the first year. The same in either dollars. */
  today: { balanceCents: number; byTax: Record<TaxTreatment, number> }
  /** The legend entry for the safety cushion; leave out when there's none. */
  cushionLabel?: string
  thisYear: number
  /** The chart's height, as CSS: it can follow the screen. */
  height: string
  /** Controls shown beside the readout. */
  actions?: ReactNode
  /** Each year's total before the latest edits, drawn as a faint line to compare with. */
  ghost?: Ghost
  /** The balance that's just enough, from the start of retirement down to your target. */
  enough?: { path: { age: number; cents: number }[]; label: string }
}

/**
 * Your balance year by year, with a readout that follows the year you point
 * at, drag to, swipe to or reach with the arrow keys, and a card that
 * shows how that year's balance moved. A line shows the balance that's
 * just enough to retire on. Changes to the plan or the range animate from
 * one picture to the next.
 */
export function ScrubChart({
  plan,
  projection,
  points,
  today,
  cushionLabel,
  thisYear,
  height,
  actions,
  ghost,
  enough,
}: ScrubChartProps) {
  const ranges = useMemo(() => chartRanges(plan), [plan])
  const [rangeKey, setRangeKey] = useState<RangeKey>('all')
  const range = ranges.find((r) => r.key === rangeKey) ?? ranges[ranges.length - 1]
  const { fromAge, toAge } = range
  const showCushion = cushionLabel !== undefined

  const target = useMemo(() => {
    // The view fits the line from before your edits and the enough line too.
    const fit = {
      ages: [...(ghost?.ages ?? []), ...(enough?.path.map((p) => p.age) ?? [])],
      totals: [...(ghost?.totals ?? []), ...(enough?.path.map((p) => p.cents) ?? [])],
    }
    const result = targetFrame(points, { fromAge, toAge }, showCushion, fit)
    // Only groups you have money in get a band, so an empty one never takes a color.
    const keys = taxGroups
      .map((g) => g.key)
      .filter((key) => result.frame.byTax[key].some((cents) => cents !== 0))
    return { ...result, keys }
  }, [points, fromAge, toAge, showCushion, ghost, enough])
  const frame = useTweened(target.frame, mixFrames)

  const [selected, setSelected] = useState<number | null>(null)
  const age = selected !== null && selected >= fromAge && selected <= toAge ? selected : null
  const [measure, { width, height: plotHeight }] = useElementSize()
  const [measureCard, { height: cardHeight }] = useElementSize()
  const sliderRef = useRef<HTMLDivElement>(null)
  const id = useId().replace(/[^\w-]/g, '')

  const geometry = useMemo(() => {
    if (width === 0 || plotHeight === 0) return null
    const plot = plotArea(width, plotHeight)
    const scale = scales(frame.view, plot)
    const xs = frame.ages.map(scale.x)
    const bands = stackBands(frame.byTax, target.keys).map((band) => ({
      key: band.key,
      area: areaPath(xs, band.lower.map(scale.y), band.upper.map(scale.y)),
      top: linePath(xs, band.upper.map(scale.y)),
    }))
    const cushion = linePath(xs, frame.floor.map(scale.y))
    const before = ghost ? linePath(ghost.ages.map(scale.x), ghost.totals.map(scale.y)) : null
    const enoughLine = enough
      ? linePath(
          enough.path.map((p) => scale.x(p.age)),
          enough.path.map((p) => scale.y(p.cents)),
        )
      : null
    return { plot, scale, bands, cushion, before, enoughLine, total: totals(frame.byTax) }
  }, [frame, width, plotHeight, target.keys, ghost, enough])

  // Sideways trackpad scrolling moves through the years. It's handled here,
  // not in React, because only a non-passive listener can stop the browser
  // treating the swipe as Back or Forward.
  useEffect(() => {
    const element = sliderRef.current
    if (!element) return
    let pending = 0
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault()
      pending += event.deltaX
      const steps = Math.trunc(pending / WHEEL_STEP)
      if (steps === 0) return
      pending -= steps * WHEEL_STEP
      setSelected((current) => clamp((current ?? fromAge) + steps, fromAge, toAge))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [fromAge, toAge])

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    if (!geometry) return
    const box = event.currentTarget.getBoundingClientRect()
    const pointed = Math.round(geometry.scale.ageAt(event.clientX - box.left))
    setSelected(clamp(pointed, fromAge, toAge))
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') event.currentTarget.setPointerCapture(event.pointerId)
    pick(event)
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' || event.currentTarget.hasPointerCapture(event.pointerId)) {
      pick(event)
    }
  }
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') setSelected(null)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step: number | undefined = keySteps[event.key]
    if (event.key === 'Home') setSelected(fromAge)
    else if (event.key === 'End') setSelected(toAge)
    else if (event.key === 'Escape') setSelected(null)
    else if (step !== undefined) {
      setSelected((current) =>
        clamp((current ?? (step > 0 ? fromAge - 1 : toAge + 1)) + step, fromAge, toAge),
      )
    } else return
    event.preventDefault()
  }
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    // A click focuses the chart too; only arriving by keyboard picks a year.
    if (event.currentTarget.matches(':focus-visible')) setSelected((s) => s ?? fromAge)
  }

  // What the readout shows: the year picked, or today.
  const index = age === null ? -1 : age - frame.ages[0]
  const valueCents = age === null ? today.balanceCents : (geometry?.total[index] ?? 0)
  const byTax =
    age === null
      ? today.byTax
      : {
          taxable: frame.byTax.taxable[index],
          preTax: frame.byTax.preTax[index],
          roth: frame.byTax.roth[index],
        }
  const year = age === null ? thisYear : calendarYear(age, plan.startAge, thisYear)
  const { peak, endingCents } = projection.summary
  const point = age === null ? undefined : points[index]
  const row = age === null ? undefined : projection.rows[index]
  const ghostIndex = age === null || !ghost ? -1 : ghost.ages.indexOf(age)
  const beforeCents = ghostIndex === -1 ? null : ghost?.totals[ghostIndex]
  const enoughCents = age === null ? undefined : enough?.path.find((p) => p.age === age)?.cents
  // Beside the cursor when there's room, on the side with more of it, and
  // just below the year picked, or above it when it's low, so the card stays
  // where you're looking without hiding it. Below the chart when there's no room.
  const cardBeside = width >= CARD_BESIDE_MIN_WIDTH
  const cardStyle = (() => {
    if (age === null || !geometry) return undefined
    const { plot, scale } = geometry
    const x = scale.x(age)
    const y = scale.y(geometry.total[index] ?? 0)
    const left = x + 16 + CARD_WIDTH <= width ? x + 16 : Math.max(x - 16 - CARD_WIDTH, 0)
    const top =
      y < plot.top + plot.height / 2
        ? Math.min(y + 24, plot.top + plot.height - cardHeight - 8)
        : Math.max(y - 24 - cardHeight, plot.top + 8)
    return { left, top, width: CARD_WIDTH }
  })()

  return (
    <figure className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <p className="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">
              {age === null ? 'Today' : `Age ${age} · ${year}`}
            </span>
            {age !== null && (
              <span className="rounded-full border px-2 text-xs">
                {age < plan.retirementAge ? 'Working' : 'Retired'}
              </span>
            )}
            {age !== null &&
              yearEvents(age, plan, projection.summary).map((event) => (
                <span
                  key={event.text}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 text-xs ${event.warning ? 'border-destructive/50 text-destructive' : ''}`}
                >
                  {event.warning && <TriangleAlertIcon className="size-3" aria-hidden />}
                  {event.text}
                </span>
              ))}
          </p>
          <p className="font-heading text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">
            {formatDollars(valueCents)}
          </p>
          <p className="text-sm text-muted-foreground">
            {age === null
              ? `Age ${plan.startAge} · peaks at ${formatCentsCompact(peak.balanceCents)} at ${peak.age} · ${formatCentsCompact(endingCents)} left at ${plan.endAge}`
              : `${signed(valueCents - today.balanceCents)} since today · at the end of the year`}
            {enoughCents !== undefined && (
              <span> · {formatCentsCompact(enoughCents)} would be enough</span>
            )}
            {beforeCents != null && beforeCents !== valueCents && (
              <span className="text-foreground">
                {' '}
                · {signed(valueCents - beforeCents)} from before your edits
              </span>
            )}
          </p>
          {age !== null && (
            // The same balance as it will be written then: a year-end balance belongs to the next age.
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground tabular-nums">
                {formatDollars(toFutureCents(valueCents, age + 1, plan))}
              </span>{' '}
              in {year} dollars, what a statement would show
              {enoughCents !== undefined &&
                ` · ${formatCentsCompact(toFutureCents(enoughCents, age + 1, plan))} would be enough`}{' '}
              · at {fractionToInput(plan.inflationRate)}% inflation
            </p>
          )}
        </div>
        {actions}
      </div>

      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {taxGroups
          .filter((g) => target.keys.includes(g.key))
          .map((g) => (
            <span key={g.key} className="flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-sm"
                style={{ backgroundColor: g.color }}
                aria-hidden
              />
              {g.label}
              <span className="font-medium text-foreground tabular-nums">
                {formatCentsCompact(byTax[g.key])}
              </span>
            </span>
          ))}
        {points.some((p) => p.experiences.length > 0) && (
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-foreground" aria-hidden />
            Experience
          </span>
        )}
        {enough && (
          <span className="flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-foreground" aria-hidden />
            {enough.label}
          </span>
        )}
        {cushionLabel && (
          <span className="flex items-center gap-1.5">
            <span
              className="w-3 border-t-[1.5px] border-dashed border-muted-foreground"
              aria-hidden
            />
            {cushionLabel}
          </span>
        )}
        {ghost && (
          <span className="flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dotted border-foreground/60" aria-hidden />
            Before your edits
          </span>
        )}
      </figcaption>

      <div ref={measure} className="min-w-0">
        <div
          ref={sliderRef}
          role="slider"
          tabIndex={0}
          aria-label="Your balance by age"
          aria-valuemin={fromAge}
          aria-valuemax={toAge}
          aria-valuenow={age ?? fromAge}
          aria-valuetext={
            age === null
              ? `Today: ${formatDollars(valueCents)}`
              : `Age ${age}, ${year}: ${formatDollars(valueCents)}`
          }
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => event.pointerType === 'mouse' && setSelected(null)}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          onBlur={() => setSelected(null)}
          className="relative cursor-crosshair touch-pan-y rounded-md overscroll-x-contain outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          style={{ height }}
        >
          {geometry && (
            <Plot
              id={id}
              plan={plan}
              thisYear={thisYear}
              geometry={geometry}
              view={frame.view}
              ages={frame.ages}
              yTicks={target.yTicks}
              points={points}
              peak={peak}
              age={age}
              showCushion={showCushion}
              enoughLabel={enough?.path[0]}
              width={width}
              height={plotHeight}
            />
          )}
          {row && cardBeside && cardStyle && (
            <YearCard
              ref={measureCard}
              row={row}
              experiences={point?.experiences ?? []}
              className="pointer-events-none absolute transition-[left,top] duration-150 ease-out motion-reduce:transition-none"
              style={cardStyle}
            />
          )}
        </div>
      </div>

      <div className="grid gap-3">
        {row && !cardBeside ? (
          <YearCard row={row} experiences={point?.experiences ?? []} className="w-full" />
        ) : (
          <p className="text-sm text-muted-foreground">
            Move along the chart to see how any year adds up: point, drag, swipe sideways, or use
            the arrow keys.
          </p>
        )}
        {ranges.length > 1 && (
          <RadioSwitch
            legend="Show"
            options={ranges.map((r) => ({ value: r.key, label: r.label }))}
            value={range.key}
            onChange={(key) => {
              setRangeKey(key)
              setSelected(null)
            }}
          />
        )}
      </div>
    </figure>
  )
}

interface PlotProps {
  id: string
  plan: Plan
  thisYear: number
  geometry: {
    plot: ReturnType<typeof plotArea>
    scale: ReturnType<typeof scales>
    bands: { key: TaxTreatment; area: string; top: string }[]
    cushion: string
    before: string | null
    enoughLine: string | null
    total: number[]
  }
  view: { fromAge: number; toAge: number; minCents: number; maxCents: number }
  ages: number[]
  yTicks: number[]
  points: ChartPoint[]
  peak: { age: number; balanceCents: number }
  age: number | null
  showCushion: boolean
  /** Where the enough line starts, labelled with your number. */
  enoughLabel?: { age: number; cents: number }
  width: number
  height: number
}

/**
 * The drawing. Marks follow the data-viz guidelines: bands with a 2px line
 * over a light wash, a hairline grid, a dashed cushion, a plain enough
 * line, 8px+ markers with a 2px ring in the card color, and two direct
 * labels: the peak and your number. Years after the one picked are dimmed,
 * so the picked year reads as "so far".
 */
function Plot({
  id,
  plan,
  thisYear,
  geometry: { plot, scale, bands, cushion, before, enoughLine, total },
  view,
  ages,
  yTicks,
  points,
  peak,
  age,
  showCushion,
  enoughLabel,
  width,
  height,
}: PlotProps) {
  const bottom = plot.top + plot.height
  const right = plot.left + plot.width
  const at = (a: number) => total[a - ages[0]] ?? 0
  const cursorX = age === null ? right + 2 : scale.x(age)
  const retiredFrom = plan.retirementAge - 1
  const showRetired = plan.retirementAge > plan.startAge && retiredFrom < view.toAge

  const layer = (
    <>
      {bands.map((band) => (
        <path key={`${band.key}-area`} d={band.area} fill={colorOf[band.key]} fillOpacity={0.14} />
      ))}
      {bands.map((band) => (
        <path
          key={`${band.key}-line`}
          d={band.top}
          fill="none"
          stroke={colorOf[band.key]}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      ))}
      {showCushion && (
        <path
          d={cushion}
          fill="none"
          stroke={ink.secondary}
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />
      )}
      {enoughLine && (
        <path
          d={enoughLine}
          fill="none"
          stroke={ink.primary}
          strokeOpacity={0.85}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
      )}
      {before && (
        <path
          d={before}
          fill="none"
          stroke={ink.primary}
          strokeOpacity={0.6}
          strokeWidth={2}
          strokeDasharray="0.5 5"
          strokeLinecap="round"
        />
      )}
    </>
  )

  const peakX = scale.x(peak.age)
  const peakShare = (peakX - plot.left) / Math.max(plot.width, 1)
  const pillX = clamp(cursorX, plot.left + 30, right - 30)
  const numberX = enoughLabel ? scale.x(enoughLabel.age) : 0
  const numberY = enoughLabel ? scale.y(enoughLabel.cents) : 0
  const numberShare = (numberX - plot.left) / Math.max(plot.width, 1)
  // Your number's label sits on the side away from your balance, so they never cross.
  const numberAbove = enoughLabel !== undefined && enoughLabel.cents >= at(enoughLabel.age)
  // The peak's label gives way to your number when the two points are close.
  const peakLabelled =
    !enoughLabel ||
    Math.abs(peakX - numberX) > 170 ||
    Math.abs(scale.y(at(peak.age)) - numberY) > 40

  return (
    // Out of the layout flow, so a fixed pixel width never stops the page from narrowing.
    <svg width={width} height={height} className="absolute inset-0 block" aria-hidden>
      <defs>
        <clipPath id={`${id}-plot`}>
          <rect x={plot.left} y={plot.top - 4} width={plot.width} height={plot.height + 8} />
        </clipPath>
        <clipPath id={`${id}-columns`}>
          <rect x={plot.left - 8} y={0} width={plot.width + 16} height={height} />
        </clipPath>
        <clipPath id={`${id}-before`}>
          <rect
            x={plot.left - 4}
            y={0}
            width={Math.max(0, cursorX - plot.left + 4)}
            height={height}
          />
        </clipPath>
        <clipPath id={`${id}-after`}>
          <rect x={cursorX} y={0} width={Math.max(0, right - cursorX + 4)} height={height} />
        </clipPath>
      </defs>

      {showRetired && (
        <g clipPath={`url(#${id}-plot)`}>
          <rect
            x={scale.x(retiredFrom)}
            y={plot.top}
            width={Math.max(0, scale.x(view.toAge) - scale.x(retiredFrom))}
            height={plot.height}
            fill={ink.primary}
            fillOpacity={0.035}
          />
          <text
            x={Math.max(scale.x(retiredFrom), plot.left) + 8}
            y={plot.top + 16}
            fill={ink.secondary}
            fontSize={11}
          >
            Retired
          </text>
        </g>
      )}

      {yTicks
        .filter((tick) => tick >= view.minCents - 1 && tick <= view.maxCents + 1)
        .map((tick) => (
          <g key={tick}>
            <line
              x1={plot.left}
              x2={right}
              y1={scale.y(tick)}
              y2={scale.y(tick)}
              stroke={tick === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'}
            />
            <text
              x={plot.left - 10}
              y={scale.y(tick) + 4}
              textAnchor="end"
              fill={ink.secondary}
              fontSize={12}
            >
              {formatCentsCompact(tick, { always: true })}
            </text>
          </g>
        ))}

      {ageTicks(view.fromAge, view.toAge, plot.width)
        // The picked year's label covers the ticks beside it.
        .filter((tick) => age === null || Math.abs(scale.x(tick) - pillX) > 36)
        .map((tick) => (
          <g key={tick} fill={ink.secondary} textAnchor="middle">
            <text x={scale.x(tick)} y={bottom + 18} fontSize={12}>
              {tick}
            </text>
            <text x={scale.x(tick)} y={bottom + 32} fontSize={10.5} fillOpacity={0.7}>
              {calendarYear(tick, plan.startAge, thisYear)}
            </text>
          </g>
        ))}

      <g clipPath={`url(#${id}-plot)`}>
        <g clipPath={`url(#${id}-before)`}>{layer}</g>
        <g clipPath={`url(#${id}-after)`} opacity={0.35}>
          {layer}
        </g>
      </g>

      <g clipPath={`url(#${id}-columns)`}>
        {points
          .filter((p) => p.experiences.length > 0)
          .map((p) => (
            <circle
              key={p.age}
              cx={scale.x(p.age)}
              cy={scale.y(at(p.age))}
              r={4.5}
              fill={ink.primary}
              stroke="var(--card)"
              strokeWidth={2}
            />
          ))}
        <circle
          cx={peakX}
          cy={scale.y(at(peak.age))}
          r={4}
          fill="var(--card)"
          stroke={ink.primary}
          strokeWidth={2}
        />
        {peakLabelled && (
          <text
            x={peakShare < 0.15 ? peakX - 6 : peakShare > 0.85 ? peakX + 6 : peakX}
            y={Math.max(scale.y(at(peak.age)) - 12, 12)}
            textAnchor={peakShare < 0.15 ? 'start' : peakShare > 0.85 ? 'end' : 'middle'}
            fill={ink.primary}
            fontSize={12}
          >
            Peak {formatCentsCompact(at(peak.age))} at {peak.age}
          </text>
        )}
        {enoughLabel && (
          <>
            <circle
              cx={numberX}
              cy={numberY}
              r={4}
              fill="var(--card)"
              stroke={ink.primary}
              strokeWidth={2}
            />
            <text
              x={numberShare > 0.7 ? numberX - 8 : numberX + 8}
              y={numberAbove ? Math.max(numberY - 12, 12) : Math.min(numberY + 18, bottom - 6)}
              textAnchor={numberShare > 0.7 ? 'end' : 'start'}
              fill={ink.primary}
              fontSize={12}
            >
              Your number {formatCentsCompact(enoughLabel.cents)}
            </text>
          </>
        )}
      </g>

      {age !== null && (
        <g pointerEvents="none">
          <line
            x1={cursorX}
            x2={cursorX}
            y1={plot.top}
            y2={bottom}
            stroke={ink.primary}
            strokeOpacity={0.5}
          />
          <circle
            cx={cursorX}
            cy={scale.y(at(age))}
            r={5}
            fill={ink.primary}
            stroke="var(--card)"
            strokeWidth={2}
          />
          <rect x={pillX - 30} y={bottom + 4} width={60} height={32} rx={6} fill={ink.primary} />
          <text
            x={pillX}
            y={bottom + 18}
            textAnchor="middle"
            fill="var(--card)"
            fontSize={12}
            fontWeight={600}
          >
            {age}
          </text>
          <text x={pillX} y={bottom + 31} textAnchor="middle" fill="var(--card)" fontSize={10.5}>
            {calendarYear(age, plan.startAge, thisYear)}
          </text>
        </g>
      )}
    </svg>
  )
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

/** "+$1.4M" or "−$20K". */
const signed = (cents: number) => `${cents < 0 ? '−' : '+'}${formatCentsCompact(Math.abs(cents))}`
