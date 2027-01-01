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

import { Button } from '@/components/ui/button'
import { inflationFactor, type Plan, type Projection } from '@/engine'
import { formatCentsCompact, formatDollars } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'
import { useElementSize } from '@/lib/use-element-size'
import { useTweened } from '@/lib/use-tweened'
import { cn } from '@/lib/utils'

import type { ChartPoint } from './chart-data'
import { ageTicks, areaPath, linePath, plotArea, scales } from './chart-geometry'
import {
  climbRange,
  growthPassesSaving,
  inTrouble,
  milestones as findMilestones,
  moneySources,
  sources as sourceList,
  type Milestone,
  type SourceKey,
} from './climb'
import {
  climbFrame,
  linePathWhere,
  mixClimbFrames,
  partTotals,
  sourceBands,
  sourceKeys,
} from './climb-geometry'
import { RetirementChart, RetirementSummary } from './retirement-glance'
import { YearCard } from './year-card'
import { calendarYear, yearEvents } from './year-facts'

/** The narrowest plot that has room for the year card beside the cursor. */
const CARD_BESIDE_MIN_WIDTH = 640
const CARD_WIDTH = 288
/** The narrowest plot that has room for the long labels. */
const LONG_LABELS_MIN_WIDTH = 560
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
const colorOf = Object.fromEntries(sourceList.map((s) => [s.key, s.color])) as Record<
  SourceKey,
  string
>

type ChartView = 'climb' | 'all'

/** Each year's total before the latest edits. */
export interface Ghost {
  ages: number[]
  totals: number[]
}

interface ClimbChartProps {
  plan: Plan
  /** In each year's own dollars. */
  projection: Projection
  points: ChartPoint[]
  /** Today's balance, before the first year. */
  todayCents: number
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
 * Your balance on its way to your number: from today until a few years into
 * retirement, with your number as the line to reach, the years you're a
 * quarter, half and three-quarters of the way, and the year growth starts
 * adding more than you save. The balance is split into what you have today,
 * what you save and what it grows, so you can watch growth take over.
 * Retirement sits beside it, on a small chart of its own, and opens the
 * chart out to every year; when money runs out or drops below the
 * cushion, the chart opens on every year instead.
 *
 * A readout follows the year you point at, drag to, swipe to or reach with
 * the arrow keys, and a card shows how that year's balance moved. Changes
 * to the plan or the view animate from one picture to the next.
 */
export function ClimbChart({
  plan,
  projection,
  points,
  todayCents,
  cushionLabel,
  thisYear,
  height,
  actions,
  ghost,
  enough,
}: ClimbChartProps) {
  const climb = climbRange(plan)
  const trouble = inTrouble(projection.summary)
  const [choice, setChoice] = useState<ChartView | null>(null)
  const shown: ChartView = climb === null ? 'all' : (choice ?? (trouble ? 'all' : 'climb'))
  const fromAge = plan.startAge
  const toAge = shown === 'climb' && climb ? climb.toAge : plan.endAge
  const showCushion = cushionLabel !== undefined

  const sources = useMemo(() => moneySources(projection.rows), [projection])
  // Your number is the balance you retire on: where the enough line starts.
  const number = enough && plan.retirementAge > plan.startAge ? enough.path[0] : undefined
  const marks = useMemo(
    () => ({
      milestones: number ? findMilestones(projection.rows, number) : [],
      passes: growthPassesSaving(projection.rows, plan.retirementAge),
    }),
    [projection, number, plan.retirementAge],
  )

  const target = useMemo(() => {
    // The view fits the line from before your edits and the enough line too.
    const fit = {
      ages: [...(ghost?.ages ?? []), ...(enough?.path.map((p) => p.age) ?? [])],
      totals: [...(ghost?.totals ?? []), ...(enough?.path.map((p) => p.cents) ?? [])],
    }
    const series = {
      ages: points.map((p) => p.age),
      sources,
      floor: points.map((p) => p.floorCents),
    }
    const result = climbFrame(series, { fromAge, toAge }, showCushion, fit)
    // Only parts there's money in get a band, so an empty one never takes a color.
    const keys = sourceKeys.filter((key) => result.frame.parts[key].some((cents) => cents !== 0))
    return { ...result, keys }
  }, [points, sources, fromAge, toAge, showCushion, ghost, enough])
  const frame = useTweened(target.frame, mixClimbFrames)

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
    const bands = sourceBands(frame.parts, target.keys).map((band) => ({
      key: band.key,
      area: areaPath(xs, band.lower.map(scale.y), band.upper.map(scale.y)),
      top: linePathWhere(xs, band.upper.map(scale.y), band.drawn),
    }))
    const cushion = linePath(xs, frame.floor.map(scale.y))
    const before = ghost ? linePath(ghost.ages.map(scale.x), ghost.totals.map(scale.y)) : null
    const enoughLine = enough
      ? linePath(
          enough.path.map((p) => scale.x(p.age)),
          enough.path.map((p) => scale.y(p.cents)),
        )
      : null
    return { plot, scale, bands, cushion, before, enoughLine, total: partTotals(frame.parts) }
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
  const show = (view: ChartView) => {
    setChoice(view)
    setSelected(null)
  }

  // What the readout shows: the year picked, or today.
  const index = age === null ? -1 : age - frame.ages[0]
  const valueCents = age === null ? todayCents : (geometry?.total[index] ?? 0)
  const parts: Record<SourceKey, number> =
    age === null
      ? { had: todayCents, saved: 0, growth: 0, short: 0 }
      : {
          had: frame.parts.had[index],
          saved: frame.parts.saved[index],
          growth: frame.parts.growth[index],
          short: frame.parts.short[index],
        }
  const year = age === null ? thisYear : calendarYear(age, plan.startAge, thisYear)
  const { peak, endingCents } = projection.summary
  const point = age === null ? undefined : points[index]
  const row = age === null ? undefined : projection.rows[index]
  const ghostIndex = age === null || !ghost ? -1 : ghost.ages.indexOf(age)
  const beforeCents = ghostIndex === -1 ? null : ghost?.totals[ghostIndex]
  const enoughCents = age === null ? undefined : enough?.path.find((p) => p.age === age)?.cents
  const onPaceCents = number ? projection.rows.find((r) => r.age === number.age)?.endCents : null
  const intro =
    shown === 'climb' && onPaceCents != null
      ? `Age ${plan.startAge} · on pace for ${formatCentsCompact(onPaceCents)} when you retire at ${plan.retirementAge}`
      : `Age ${plan.startAge} · peaks at ${formatCentsCompact(peak.balanceCents)} at ${peak.age} · ${formatCentsCompact(endingCents)} left at ${plan.endAge}`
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
  const retiredExperiences = points
    .filter((p) => p.age >= plan.retirementAge)
    .reduce((count, p) => count + p.experiences.length, 0)

  // On the climb, retirement is a column of its own beside it, after a
  // divider: a summary level with the readout, and its chart in the same row
  // as the climb, so the two share a height, a baseline and a row of ages.
  // On narrow screens it follows the climb instead.
  const split = shown === 'climb'

  return (
    <figure
      className={cn(
        'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4',
        split && 'lg:grid-cols-[minmax(0,1fr)_1px_17rem] lg:gap-x-6',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 lg:col-start-1 lg:row-start-1">
        <div className="grid gap-1">
          <p className="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">
              {age === null ? 'Today' : `Age ${age} · ${year}`}
            </span>
            {age !== null && (
              <span
                className={cn(
                  'rounded-full px-2 py-px text-xs font-medium',
                  age < plan.retirementAge
                    ? 'bg-brand/15 text-brand'
                    : 'bg-experience/15 text-experience',
                )}
              >
                {age < plan.retirementAge ? 'Working' : 'Retired'}
              </span>
            )}
            {age !== null &&
              yearEvents(age, plan, projection.summary).map((event) => (
                <span
                  key={event.text}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-px text-xs ${event.warning ? 'border-destructive/50 text-destructive' : ''}`}
                >
                  {event.warning && <TriangleAlertIcon className="size-3" aria-hidden />}
                  {event.text}
                </span>
              ))}
          </p>
          <p className="bg-gradient-to-b from-foreground to-foreground/65 bg-clip-text font-heading text-4xl font-semibold tracking-tighter text-transparent tabular-nums sm:text-[3.25rem] sm:leading-[1.1]">
            {formatDollars(valueCents)}
          </p>
          <p className="text-sm text-muted-foreground">
            {age === null
              ? intro
              : `${signed(valueCents - todayCents)} since today · at the end of the year`}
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
            // What that balance buys, in today's dollars: a year-end balance belongs to the next age.
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground tabular-nums">
                {formatDollars(Math.round(valueCents / inflationFactor(age + 1, plan)))}
              </span>{' '}
              in today's dollars, what it would buy now, at {fractionToInput(plan.inflationRate)}%
              inflation
            </p>
          )}
        </div>
        {actions}
      </div>

      <figcaption className="flex flex-wrap gap-1.5 text-xs text-muted-foreground lg:col-start-1 lg:row-start-2 [&>span]:rounded-full [&>span]:border [&>span]:border-border [&>span]:bg-foreground/[0.03] [&>span]:px-2.5 [&>span]:py-1">
        {sourceList
          .filter((s) => target.keys.includes(s.key))
          .map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-sm"
                style={{ backgroundColor: s.color }}
                aria-hidden
              />
              {s.label}
              <span className="font-medium text-foreground tabular-nums">
                {formatCentsCompact(parts[s.key])}
              </span>
            </span>
          ))}
        {points.some((p) => p.experiences.length > 0) && (
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-experience" aria-hidden />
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

      <div ref={measure} className="min-w-0 lg:col-start-1 lg:row-start-3">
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
              peak={peak.age >= fromAge && peak.age <= toAge ? peak : null}
              age={age}
              showCushion={showCushion}
              number={number}
              marks={shown === 'climb' ? marks : { milestones: [], passes: null }}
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

      <div className="flex flex-wrap items-center justify-between gap-3 lg:col-start-1 lg:row-start-4">
        {row && !cardBeside ? (
          <YearCard row={row} experiences={point?.experiences ?? []} className="w-full" />
        ) : (
          <p className="text-sm text-muted-foreground">
            Move along the chart to see how any year adds up: point, drag, swipe sideways, or use
            the arrow keys.
          </p>
        )}
        {shown === 'all' && climb && (
          <Button variant="outline" size="sm" onClick={() => show('climb')}>
            Show the climb to your number
          </Button>
        )}
      </div>

      {split && (
        <>
          <div
            className="hidden bg-border lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:block"
            aria-hidden
          />
          <RetirementSummary
            plan={plan}
            projection={projection}
            experiences={retiredExperiences}
            className="border-t pt-4 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:border-t-0 lg:pt-0"
          />
          <RetirementChart
            plan={plan}
            projection={projection}
            sources={sources}
            enough={enough?.path}
            thisYear={thisYear}
            onShowAll={() => show('all')}
            className="lg:col-start-3 lg:row-start-3"
          />
          <div className="lg:col-start-3 lg:row-start-4">
            <Button variant="outline" size="sm" onClick={() => show('all')}>
              Show all years to {plan.endAge}
            </Button>
          </div>
        </>
      )}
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
    bands: { key: SourceKey; area: string; top: string }[]
    cushion: string
    before: string | null
    enoughLine: string | null
    total: number[]
  }
  view: { fromAge: number; toAge: number; minCents: number; maxCents: number }
  ages: number[]
  yTicks: number[]
  points: ChartPoint[]
  /** The peak, when it's in the years shown. */
  peak: { age: number; balanceCents: number } | null
  age: number | null
  showCushion: boolean
  /** Your number: the balance to retire on, at the end of your last working year. */
  number?: { age: number; cents: number }
  marks: { milestones: Milestone[]; passes: number | null }
  width: number
  height: number
}

/**
 * The drawing. Marks follow the data-viz guidelines: bands with a 2px line
 * over a light wash, a hairline grid, a dashed cushion, a plain enough
 * line, 8px+ markers with a 2px ring in the card color, and direct labels
 * for your number, the milestones and the peak. Your number is a line
 * across the chart with a flag where you reach it. Years after the one
 * picked are dimmed, so the picked year reads as "so far".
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
  number,
  marks,
  width,
  height,
}: PlotProps) {
  const bottom = plot.top + plot.height
  const right = plot.left + plot.width
  const at = (a: number) => total[a - ages[0]] ?? 0
  const cursorX = age === null ? right + 2 : scale.x(age)
  const retiredFrom = plan.retirementAge - 1
  const showRetired = plan.retirementAge > plan.startAge && retiredFrom < view.toAge
  const long = plot.width >= LONG_LABELS_MIN_WIDTH

  const numberX = number ? scale.x(number.age) : 0
  const numberY = number ? scale.y(number.cents) : 0
  const reachedY = number ? scale.y(at(number.age)) : 0
  const shortCents = number ? number.cents - at(number.age) : 0

  const layer = (
    <>
      {bands.map((band) => (
        <path key={`${band.key}-area`} d={band.area} fill={`url(#${id}-fill-${band.key})`} />
      ))}
      {bands.map((band, i) => (
        <path
          key={`${band.key}-line`}
          d={band.top}
          fill="none"
          stroke={colorOf[band.key]}
          strokeWidth={i === bands.length - 1 ? 2.25 : 1.5}
          strokeLinejoin="round"
          style={
            i === bands.length - 1
              ? {
                  filter: `drop-shadow(0 0 6px color-mix(in oklab, ${colorOf[band.key]} 45%, transparent))`,
                }
              : undefined
          }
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
      {number && (
        // Your number, as a line across the years before it, to watch the gap close.
        <line
          x1={plot.left}
          x2={numberX}
          y1={numberY}
          y2={numberY}
          stroke={ink.primary}
          strokeOpacity={0.5}
          strokeDasharray="2 4"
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
      {marks.passes !== null && (
        // The year growth passes saving, from the axis up to the balance.
        <line
          x1={scale.x(marks.passes)}
          x2={scale.x(marks.passes)}
          y1={bottom}
          y2={scale.y(at(marks.passes))}
          stroke={ink.primary}
          strokeOpacity={0.45}
          strokeDasharray="2 3"
        />
      )}
    </>
  )

  const peakX = peak ? scale.x(peak.age) : 0
  const peakShare = (peakX - plot.left) / Math.max(plot.width, 1)
  const pillX = clamp(cursorX, plot.left + 30, right - 30)
  // The peak's label gives way to your number's, at the left, when they're close.
  const peakLabelled =
    peak !== null &&
    (!number || peakX - plot.left > 240 || Math.abs(scale.y(at(peak.age)) - numberY) > 40)
  const passes =
    marks.passes === null ? null : passesLabel(marks.passes, scale.x(marks.passes), plot)

  return (
    // Out of the layout flow, so a fixed pixel width never stops the page from narrowing.
    <svg width={width} height={height} className="absolute inset-0 block" aria-hidden>
      <defs>
        {bands.map((band) => (
          <linearGradient key={band.key} id={`${id}-fill-${band.key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={colorOf[band.key]} stopOpacity={0.34} />
            <stop offset="1" stopColor={colorOf[band.key]} stopOpacity={0.04} />
          </linearGradient>
        ))}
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
            y={bottom - 10}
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
        {passes && (
          <text
            x={passes.x}
            y={bottom - 10}
            textAnchor={passes.anchor}
            fill={ink.primary}
            fontSize={11}
          >
            {passes.text}
          </text>
        )}
      </g>

      <g clipPath={`url(#${id}-columns)`}>
        {points
          .filter((p) => p.experiences.length > 0)
          .map((p) => (
            <circle
              key={p.age}
              cx={scale.x(p.age)}
              cy={scale.y(at(p.age))}
              r={5}
              fill="var(--viz-experience)"
              stroke="var(--card)"
              strokeWidth={2}
            />
          ))}
        {marks.milestones.map((m) => {
          const x = scale.x(m.age)
          const y = scale.y(at(m.age))
          return (
            <g key={m.share}>
              <circle cx={x} cy={y} r={4} fill="var(--card)" stroke={ink.primary} strokeWidth={2} />
              {/* Above and to the left, in the open space over a rising line. */}
              <text x={x - 9} y={y - 9} textAnchor="end" fill={ink.primary} fontSize={12}>
                {long ? `${m.share * 100}% at ${m.age}` : `${m.share * 100}%`}
              </text>
            </g>
          )
        })}
        {peak && (
          <circle
            cx={peakX}
            cy={scale.y(at(peak.age))}
            r={4}
            fill="var(--card)"
            stroke={ink.primary}
            strokeWidth={2}
          />
        )}
        {peak && peakLabelled && (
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
        {number && (
          <>
            <text x={plot.left + 6} y={Math.max(numberY - 8, 12)} fill={ink.primary} fontSize={12}>
              <tspan fontWeight={600}>Your number {formatCentsCompact(number.cents)}</tspan>
              {long && ` to retire at ${plan.retirementAge}`}
            </text>
            {shortCents > 0 && reachedY - numberY > 18 && (
              // How far short you'd retire, between your balance and your number.
              <g stroke={ink.primary} strokeOpacity={0.6}>
                <line x1={numberX - 6} x2={numberX - 6} y1={numberY + 4} y2={reachedY - 4} />
                <text
                  x={numberX - 12}
                  y={(numberY + reachedY) / 2 + 4}
                  textAnchor="end"
                  fill={ink.primary}
                  stroke="none"
                  fontSize={12}
                >
                  {formatCentsCompact(shortCents)} short
                </text>
              </g>
            )}
            {/* A flag where you reach it. */}
            <path
              d={`M${numberX},${numberY - 4}V${numberY - 22}L${numberX + 11},${numberY - 18}L${numberX},${numberY - 14}`}
              fill={ink.primary}
              stroke={ink.primary}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            <circle
              cx={numberX}
              cy={numberY}
              r={4}
              fill="var(--card)"
              stroke={ink.primary}
              strokeWidth={2}
            />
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

/** Roughly how wide 11px text is, a character at a time. */
const CHAR_WIDTH = 6

/**
 * Where the label for the year growth passes saving goes: the longest
 * wording that fits beside its line, on the right if it can, else the
 * left, and the shortest on the roomier side when none fits.
 */
function passesLabel(age: number, x: number, plot: ReturnType<typeof plotArea>) {
  const room = { right: plot.left + plot.width - x - 6, left: x - plot.left - 6 }
  const wordings = [
    `From ${age}, growth adds more each year than you save`,
    `From ${age}, growth passes saving`,
    'Growth passes saving',
  ]
  for (const text of wordings) {
    const width = text.length * CHAR_WIDTH
    if (width <= room.right) return { text, x: x + 6, anchor: 'start' as const }
    if (width <= room.left) return { text, x: x - 6, anchor: 'end' as const }
  }
  const text = wordings[wordings.length - 1]
  return room.right >= room.left
    ? { text, x: x + 6, anchor: 'start' as const }
    : { text, x: x - 6, anchor: 'end' as const }
}

/** "+$1.4M" or "−$20K". */
const signed = (cents: number) => `${cents < 0 ? '−' : '+'}${formatCentsCompact(Math.abs(cents))}`
