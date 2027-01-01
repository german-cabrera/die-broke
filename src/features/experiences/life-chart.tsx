import { ChevronLeftIcon, ChevronRightIcon, TriangleAlertIcon } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'

import { RadioSwitch } from '@/components/radio-switch'
import { Button } from '@/components/ui/button'
import type { Experience, Season } from '@/data'
import { inflationFactor, toFutureCents, type Plan, type Projection } from '@/engine'
import { ageTicks, areaPath, linePath, niceTicks, scales } from '@/features/plan/chart-geometry'
import { calendarYear, yearEvents } from '@/features/plan/year-facts'
import { formatCents, formatCentsCompact, formatDollars } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'
import { useElementSize } from '@/lib/use-element-size'
import { useTweened } from '@/lib/use-tweened'
import { cn } from '@/lib/utils'

import { laneColumns, laneItems, type LaneColumn, type LaneItem } from './lane'

const ink = { primary: 'var(--foreground)', secondary: 'var(--muted-foreground)' }
/** Money in the accent, experiences warm, as on the Plan tab. */
const money = 'var(--viz-growth)'
const experience = 'var(--viz-experience)'
/** The dollar axis, kept still on the left while the years scroll. */
const AXIS_WIDTH = 56
/** Room above the plot for the peak's label, and below it for the ages and years. */
const PLOT_TOP = 28
const PLOT_BOTTOM = 40
/**
 * Up close, years get room enough for the shortest season to be this wide,
 * within these bounds; with no seasons, the least.
 */
const MIN_COLUMN = 150
const MIN_YEAR = 16
const MAX_YEAR = 64
/** The lane's row of season names, and each experience under it. */
const LANE_HEADER = 26
const LANE_ROW = 30
/** The most experiences a column shows; past it, the last row says how many more. */
const MAX_ROWS = 6
/** The narrowest chips with room for a name, and for an age. */
const CHIP_NAME_MIN = 88
const CHIP_AGE_MIN = 40
const keySteps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -5,
  PageUp: 5,
}

const mixNumber = (from: number, to: number, t: number) => from + (to - from) * t

type Zoom = 'close' | 'whole'
const zoomOptions: { value: Zoom; label: string }[] = [
  { value: 'close', label: 'Close-up' },
  { value: 'whole', label: 'Whole life' },
]

interface LifeChartProps {
  plan: Plan
  /** In each year's own dollars. */
  projection: Projection
  experiences: Experience[]
  seasons: Season[]
  selectedId: string | null
  /** Picks an experience, or null to let it go. */
  onSelect: (id: string | null) => void
  /** Each year's balance without the picked experience, a row per age. */
  without: number[] | null
  /** Shows a group of the list below: a season's id, or "other" for ages outside seasons. */
  onShowGroup: (key: string) => void
  thisYear: number
}

/**
 * Your life on one age axis: your money from now to the end of your plan
 * above, its climb, peak and spend-down, and the seasons of your life below
 * as columns, each listing the experiences that start in it. Picking an
 * experience draws your money without it, so the gap is what it costs.
 *
 * Up close, each year gets room enough for the shortest season to list its
 * experiences by name, and the years scroll sideways under a still dollar
 * axis; the whole life fits the screen instead, with compact columns.
 *
 * A readout follows the year you point at, tap or reach with the arrow
 * keys. Balances are in each year's own dollars, like the Plan tab;
 * experience costs are in today's.
 */
export function LifeChart({
  plan,
  projection,
  experiences,
  seasons,
  selectedId,
  onSelect,
  without,
  onShowGroup,
  thisYear,
}: LifeChartProps) {
  const id = useId()
  const [measureViewport, viewport] = useElementSize()
  const [measureChart, chart] = useElementSize()
  const scroller = useRef<HTMLDivElement | null>(null)
  const viewportRef = useCallback(
    (element: HTMLDivElement | null) => {
      scroller.current = element
      return measureViewport(element)
    },
    [measureViewport],
  )
  const [age, setAge] = useState<number | null>(null)
  const [zoom, setZoom] = useState<Zoom>('close')
  const [scrollX, setScrollX] = useState(0)
  const fromAge = plan.startAge
  const toAge = plan.endAge
  const { rows, summary } = projection
  const totals = rows.map((row) => row.endCents)

  const items = useMemo(
    () => laneItems(experiences, seasons, { fromAge, toAge }),
    [experiences, seasons, fromAge, toAge],
  )
  const columns = useMemo(
    () => laneColumns(seasons, items, { fromAge, toAge }),
    [seasons, items, fromAge, toAge],
  )

  // How wide the years are: up close, wide enough for the shortest season's
  // names, scrolling when that's wider than the screen.
  const years = toAge - fromAge + 1
  const shortest = Math.min(
    ...columns.filter((c) => c.season).map((c) => c.endAge - c.startAge + 1),
  )
  const closeWidth = Math.ceil(years * clamp(MIN_COLUMN / shortest, MIN_YEAR, MAX_YEAR))
  const canZoom = viewport.width > 0 && closeWidth > viewport.width + 1
  const zoomed = canZoom && zoom === 'close'
  const width = zoomed ? closeWidth : viewport.width

  // Up close, the dollar scale fits the years in view, a year either side,
  // and eases to its new height as you scroll: early years aren't flattened
  // by the balance decades later.
  const view = zoomed
    ? {
        from: Math.floor(fromAge - 0.5 + (scrollX / width) * years) - 1,
        to: Math.ceil(fromAge - 0.5 + ((scrollX + viewport.width) / width) * years) + 1,
      }
    : { from: fromAge, to: toAge }
  const inView = (values: number[]) =>
    values.slice(Math.max(0, view.from - fromAge), Math.max(0, view.to - fromAge + 1))
  const shownValues = [...inView(totals), ...(without ? inView(without) : [])]
  const nice = niceTicks(Math.min(0, ...shownValues), Math.max(0, ...shownValues), 4)
  const range = {
    min: useTweened(nice.min, mixNumber, 350),
    max: useTweened(nice.max, mixNumber, 350),
    ticks: nice.ticks,
  }
  const ticks = range.ticks.filter((tick) => tick >= range.min - 1 && tick <= range.max + 1)
  const plot = {
    left: 0,
    top: PLOT_TOP,
    width,
    height: Math.max(0, chart.height - PLOT_TOP - PLOT_BOTTOM),
  }
  // Half a year either side, so the first and last seasons get all their years.
  const scale = scales(
    { fromAge: fromAge - 0.5, toAge: toAge + 0.5, minCents: range.min, maxCents: range.max },
    plot,
  )
  const at = (a: number) => totals[a - fromAge] ?? 0

  const row = age === null ? undefined : rows[age - fromAge]
  const valueCents = row ? row.endCents : rows[0].startCents
  const withoutCents = age === null || !without ? null : without[age - fromAge]
  const year = age === null ? thisYear : calendarYear(age, fromAge, thisYear)
  const seasonNow =
    age === null ? undefined : seasons.find((s) => s.startAge <= age && age <= s.endAge)
  const costOf = (itemId: string) => experiences.find((e) => e.id === itemId)?.costCents ?? 0
  const thisYearItems =
    age === null
      ? []
      : items.filter((item) => !item.done && item.startAge <= age && age <= item.endAge)
  const selected = items.find((item) => item.id === selectedId)

  // Bring a picked experience into view, picked here or in the list, and
  // again if the years are resized; not as you scroll, which would fight you.
  const pickedX = selected ? scale.x(selected.startAge) : null
  useEffect(() => {
    if (pickedX !== null) reveal(scroller.current, pickedX)
  }, [selectedId, pickedX])

  const ageAt = (clientX: number, element: HTMLElement) => {
    const { left } = element.getBoundingClientRect()
    return clamp(Math.round(scale.ageAt(clientX - left)), fromAge, toAge)
  }
  // A tap or click picks a year; on touch screens a drag scrolls the years.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    setAge(ageAt(event.clientX, event.currentTarget))
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') setAge(ageAt(event.clientX, event.currentTarget))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = keySteps[event.key]
    let next: number | null | undefined
    if (step !== undefined) next = clamp((age ?? fromAge - 1) + step, fromAge, toAge)
    else if (event.key === 'Home') next = fromAge
    else if (event.key === 'End') next = toAge
    else if (event.key === 'Escape') next = null
    if (next === undefined) return
    event.preventDefault()
    setAge(next)
    if (next !== null) reveal(scroller.current, scale.x(next))
  }
  const scrollBy = (direction: number) =>
    scroller.current?.scrollBy({
      left: direction * scroller.current.clientWidth * 0.8,
      behavior: 'smooth',
    })

  const laneRows = Math.max(1, ...columns.map((c) => Math.min(c.items.length, MAX_ROWS)))
  const laneHeight = LANE_HEADER + laneRows * LANE_ROW + 6

  return (
    <figure className="grid min-w-0 gap-4">
      {/* A grid, not a wrapping row: a longer readout narrows, never pushes the controls down. */}
      <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        {/* Each line keeps its height, so pointing at a year never moves the chart under the pointer. */}
        <div className="grid min-w-0 gap-1">
          <p className="flex min-h-6 flex-nowrap items-center gap-x-2 overflow-hidden text-sm whitespace-nowrap text-muted-foreground">
            <span className="font-medium text-foreground">
              {age === null ? 'Today' : `Age ${age} · ${year}`}
            </span>
            {seasonNow && (
              <span className="rounded-full bg-experience/15 px-2 py-px text-xs font-medium text-experience">
                {seasonNow.name}
              </span>
            )}
            {age !== null && (
              <span className="rounded-full border px-2 text-xs">
                {age < plan.retirementAge ? 'Working' : 'Retired'}
              </span>
            )}
            {age !== null &&
              yearEvents(age, plan, summary).map((event) => (
                <span
                  key={event.text}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 text-xs',
                    event.warning && 'border-destructive/50 text-destructive',
                  )}
                >
                  {event.warning && <TriangleAlertIcon className="size-3" aria-hidden />}
                  {event.text}
                </span>
              ))}
          </p>
          <p className="bg-gradient-to-b from-foreground to-foreground/65 bg-clip-text font-heading text-4xl font-semibold tracking-tighter text-transparent tabular-nums sm:text-[2.75rem] sm:leading-[1.15]">
            {formatDollars(valueCents)}
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {age === null ? (
              peakText(summary, toAge)
            ) : (
              // What that balance buys, in today's dollars: a year-end balance belongs to the next age.
              <>
                <span className="font-medium text-foreground tabular-nums">
                  {formatDollars(Math.round(valueCents / inflationFactor(age + 1, plan)))}
                </span>{' '}
                in today's dollars
              </>
            )}
            {withoutCents !== null && withoutCents > valueCents && selected && (
              <span className="text-foreground">
                {' '}
                · {formatCentsCompact(withoutCents - valueCents)} less with {selected.title}
              </span>
            )}
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {age === null
              ? 'Point at a year to see it, or pick an experience to see what it costs you.'
              : thisYearItems.length === 0
                ? 'No experiences this year'
                : `This year: ${thisYearItems
                    .map((item) => `${item.title} ${formatCents(costOf(item.id))}`)
                    .join(' · ')}, in today's dollars`}
          </p>
        </div>
        <div className="grid justify-items-start gap-2 sm:justify-items-end">
          {canZoom && (
            <RadioSwitch legend="Show" options={zoomOptions} value={zoom} onChange={setZoom} />
          )}
          <p className="text-xs text-muted-foreground sm:text-right">
            In each year's own dollars, at {fractionToInput(plan.inflationRate)}% inflation
          </p>
        </div>
      </div>

      <figcaption className="flex flex-wrap gap-1.5 text-xs text-muted-foreground [&>span]:rounded-full [&>span]:border [&>span]:border-border [&>span]:bg-foreground/[0.03] [&>span]:px-2.5 [&>span]:py-1">
        <span className="flex items-center gap-1.5">
          <span className="w-3 border-t-2 border-[var(--viz-growth)]" aria-hidden />
          Your money
        </span>
        {items.some((i) => !i.done) && (
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-experience" aria-hidden />
            Experience
          </span>
        )}
        {plan.floorCents > 0 && (
          <span className="flex items-center gap-1.5">
            <span
              className="w-3 border-t-[1.5px] border-dashed border-muted-foreground"
              aria-hidden
            />
            Safety cushion
          </span>
        )}
        {without && selected && (
          <span className="flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dotted border-foreground/60" aria-hidden />
            Without {selected.title}
          </span>
        )}
      </figcaption>

      <div className="grid grid-cols-[auto_minmax(0,1fr)]">
        <MoneyAxis ticks={ticks} scale={scale} height={chart.height} />
        <div
          ref={viewportRef}
          onScroll={(event) => setScrollX(event.currentTarget.scrollLeft)}
          className="min-w-0 overflow-x-auto overscroll-x-contain pb-2"
        >
          <div className="relative" style={{ width: width || '100%' }}>
            <div
              ref={measureChart}
              role="slider"
              tabIndex={0}
              aria-label="Your money by age"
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
              onPointerLeave={(event) => event.pointerType === 'mouse' && setAge(null)}
              onKeyDown={onKeyDown}
              onBlur={() => setAge(null)}
              className="relative cursor-crosshair touch-manipulation rounded-md outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              style={{ height: 'clamp(240px, 42vh, 440px)' }}
            >
              {width > 0 && (
                <MoneyPlot
                  id={id}
                  plan={plan}
                  rows={rows}
                  totals={totals}
                  without={without}
                  items={items}
                  selected={selected}
                  ticks={ticks}
                  scale={scale}
                  plot={plot}
                  height={chart.height}
                  age={age}
                  thisYear={thisYear}
                  peak={summary.peak}
                  at={at}
                />
              )}
            </div>
            {width > 0 && (
              <SeasonLane
                columns={columns}
                scale={scale}
                height={laneHeight}
                selectedId={selectedId}
                onSelect={onSelect}
                onShowGroup={onShowGroup}
                age={age}
                retiredAge={
                  plan.retirementAge > fromAge && plan.retirementAge <= toAge
                    ? plan.retirementAge
                    : null
                }
                onHover={(clientX, element) => setAge(ageAt(clientX, element))}
                onLeave={() => setAge(null)}
              />
            )}
          </div>
        </div>
      </div>

      {zoomed && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>Scroll sideways to see every year, or show your whole life at once.</p>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Earlier years"
              onClick={() => scrollBy(-1)}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Later years"
              onClick={() => scrollBy(1)}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        </div>
      )}
    </figure>
  )
}

type Scale = ReturnType<typeof scales>

/** The dollar labels, beside the years rather than in them, so they stay put as the years scroll. */
function MoneyAxis({ ticks, scale, height }: { ticks: number[]; scale: Scale; height: number }) {
  return (
    <svg width={AXIS_WIDTH} height={height} className="block" aria-hidden>
      {height > 0 &&
        ticks.map((tick) => (
          <text
            key={tick}
            x={AXIS_WIDTH - 10}
            y={scale.y(tick) + 4}
            textAnchor="end"
            fill={ink.secondary}
            fontSize={12}
          >
            {formatCentsCompact(tick, { always: true })}
          </text>
        ))}
    </svg>
  )
}

interface MoneyPlotProps {
  id: string
  plan: Plan
  rows: Projection['rows']
  totals: number[]
  without: number[] | null
  items: LaneItem[]
  selected: LaneItem | undefined
  ticks: number[]
  scale: Scale
  plot: { left: number; top: number; width: number; height: number }
  height: number
  age: number | null
  thisYear: number
  peak: Projection['summary']['peak']
  at: (age: number) => number
}

/**
 * The money curve over a light wash, a hairline grid, the years you're
 * retired shaded, and your experiences on it: one-offs as dots, yearly
 * ones as a band along their years. A picked experience is drawn bolder
 * and named, with your money without it as a dotted line.
 */
function MoneyPlot({
  id,
  plan,
  rows,
  totals,
  without,
  items,
  selected,
  ticks,
  scale,
  plot,
  height,
  age,
  thisYear,
  peak,
  at,
}: MoneyPlotProps) {
  const right = plot.left + plot.width
  const bottom = plot.top + plot.height
  const xs = rows.map((r) => scale.x(r.age))
  const curve = linePath(xs, totals.map(scale.y))
  const wash = areaPath(
    xs,
    rows.map(() => scale.y(0)),
    totals.map(scale.y),
  )
  const withoutLine = without ? linePath(xs, without.map(scale.y)) : null
  const cushion =
    plan.floorCents > 0
      ? linePath(
          xs,
          rows.map((r) => scale.y(toFutureCents(plan.floorCents, r.age + 1, plan))),
        )
      : null
  const retires = plan.retirementAge > plan.startAge && plan.retirementAge <= plan.endAge
  const retiredX = scale.x(plan.retirementAge - 0.5)
  const counted = items.filter((item) => !item.done)
  const oneOffAges = [
    ...new Set(counted.filter((i) => i.startAge === i.endAge).map((i) => i.startAge)),
  ]
  const yearly = counted.filter((i) => i.endAge > i.startAge)
  const alongCurve = (item: LaneItem) =>
    linePath(
      range0(item.startAge, item.endAge).map(scale.x),
      range0(item.startAge, item.endAge).map((a) => scale.y(at(a))),
    )
  const picked = selected && !selected.done ? selected : undefined
  const pickedLabel = picked ? selectionLabel(picked, scale, at, plot) : null
  const peakLabel = {
    x: clamp(scale.x(peak.age), plot.left + 60, right - 60),
    y: Math.max(scale.y(peak.balanceCents) - 12, 12),
  }
  // The peak's label gives way to the picked experience's when they'd overlap.
  const peakLabelled =
    !pickedLabel ||
    Math.abs(pickedLabel.x - peakLabel.x) > 150 ||
    Math.abs(pickedLabel.y - peakLabel.y) > 16
  const pillX = clamp(age === null ? 0 : scale.x(age), plot.left + 30, right - 30)

  return (
    // Out of the layout flow, so a fixed pixel width never stops the page from narrowing.
    <svg width={plot.width} height={height} className="absolute inset-0 block" aria-hidden>
      <defs>
        <clipPath id={`${id}-plot`}>
          <rect x={plot.left} y={0} width={plot.width} height={height} />
        </clipPath>
        <linearGradient id={`${id}-wash`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={money} stopOpacity={0.3} />
          <stop offset="1" stopColor={money} stopOpacity={0.02} />
        </linearGradient>
      </defs>
      {retires && (
        <g>
          <rect
            x={retiredX}
            y={plot.top}
            width={Math.max(0, right - retiredX)}
            height={plot.height}
            fill={ink.primary}
            fillOpacity={0.035}
          />
          <text x={retiredX + 8} y={bottom - 10} fill={ink.secondary} fontSize={11}>
            Retired
          </text>
        </g>
      )}
      {ticks.map((tick) => (
        <line
          key={tick}
          x1={plot.left}
          x2={right}
          y1={scale.y(tick)}
          y2={scale.y(tick)}
          stroke={tick === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'}
        />
      ))}
      {ageTicks(plan.startAge, plan.endAge, plot.width)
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
        <path d={wash} fill={`url(#${id}-wash)`} />
        {cushion && (
          <path
            d={cushion}
            fill="none"
            stroke={ink.secondary}
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
        )}
        {withoutLine && (
          <path
            d={withoutLine}
            fill="none"
            stroke={ink.primary}
            strokeOpacity={0.6}
            strokeWidth={2}
            strokeDasharray="0.5 5"
            strokeLinecap="round"
          />
        )}
        {yearly.map((item) => (
          <path
            key={item.id}
            d={alongCurve(item)}
            fill="none"
            stroke={experience}
            strokeOpacity={item.id === picked?.id ? 0.6 : 0.3}
            strokeWidth={item.id === picked?.id ? 10 : 7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        <path
          d={curve}
          fill="none"
          stroke={money}
          strokeWidth={2.25}
          strokeLinejoin="round"
          style={{ filter: `drop-shadow(0 0 6px color-mix(in oklab, ${money} 45%, transparent))` }}
        />
        {oneOffAges.map((a) => (
          <circle
            key={a}
            cx={scale.x(a)}
            cy={scale.y(at(a))}
            r={4.5}
            fill={experience}
            stroke="var(--card)"
            strokeWidth={2}
          />
        ))}
        {picked && picked.startAge === picked.endAge && (
          <>
            <circle
              cx={scale.x(picked.startAge)}
              cy={scale.y(at(picked.startAge))}
              r={12}
              fill={experience}
              fillOpacity={0.18}
            />
            <circle
              cx={scale.x(picked.startAge)}
              cy={scale.y(at(picked.startAge))}
              r={6.5}
              fill={experience}
              stroke="var(--card)"
              strokeWidth={2.5}
            />
          </>
        )}
        <circle
          cx={scale.x(peak.age)}
          cy={scale.y(peak.balanceCents)}
          r={4}
          fill="var(--card)"
          stroke={money}
          strokeWidth={2}
        />
        {peakLabelled && (
          <text
            x={peakLabel.x}
            y={peakLabel.y}
            textAnchor="middle"
            fill={ink.primary}
            fontSize={12}
          >
            Peak {formatCentsCompact(peak.balanceCents)} at {peak.age}
          </text>
        )}
        {pickedLabel && picked && (
          <text
            x={pickedLabel.x}
            y={pickedLabel.y}
            textAnchor={pickedLabel.anchor}
            fill={ink.primary}
            fontSize={12}
            fontWeight={600}
            stroke="var(--card)"
            strokeWidth={4}
            paintOrder="stroke"
          >
            {picked.title}
          </text>
        )}
      </g>

      {age !== null && (
        <g pointerEvents="none">
          <line
            x1={scale.x(age)}
            x2={scale.x(age)}
            y1={plot.top}
            y2={bottom}
            stroke={ink.primary}
            strokeOpacity={0.5}
          />
          <circle
            cx={scale.x(age)}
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

interface SeasonLaneProps {
  columns: LaneColumn[]
  scale: Scale
  height: number
  selectedId: string | null
  onSelect: (id: string | null) => void
  onShowGroup: (key: string) => void
  age: number | null
  /** The first age you're retired, marked across the lane; null when it isn't shown. */
  retiredAge: number | null
  onHover: (clientX: number, element: HTMLElement) => void
  onLeave: () => void
}

/**
 * The seasons of your life under the chart, on its age axis: each a column
 * listing the experiences that start in it as chips, cut to its width, with
 * the ages no season covers as plain columns. A column with more than fits
 * says how many more, and opens its part of the list.
 */
function SeasonLane({
  columns,
  scale,
  height,
  selectedId,
  onSelect,
  onShowGroup,
  age,
  retiredAge,
  onHover,
  onLeave,
}: SeasonLaneProps) {
  const seasonIndex = new Map(columns.filter((c) => c.season).map((c, i) => [c.key, i] as const))
  return (
    <div
      className="relative mt-1"
      style={{ height }}
      onPointerMove={(event) =>
        event.pointerType === 'mouse' && onHover(event.clientX, event.currentTarget)
      }
      onPointerLeave={(event) => event.pointerType === 'mouse' && onLeave()}
    >
      <h3 className="sr-only">Your seasons and experiences</h3>
      {columns.map((column) => {
        const left = scale.x(column.startAge - 0.5)
        const width = scale.x(column.endAge + 0.5) - left
        const index = seasonIndex.get(column.key)
        const overflow = column.items.length > MAX_ROWS
        const shown = overflow ? column.items.slice(0, MAX_ROWS - 1) : column.items
        const chips = width - 8
        return (
          <div
            key={column.key}
            className={cn(
              'absolute inset-y-0 rounded-lg',
              index !== undefined &&
                (index % 2 === 0
                  ? 'bg-foreground/[0.035] ring-1 ring-foreground/[0.05] ring-inset'
                  : 'bg-foreground/[0.06] ring-1 ring-foreground/[0.06] ring-inset'),
            )}
            // A 2px gap between columns.
            style={{ left: left + 1, width: Math.max(0, width - 2) }}
          >
            {column.season && width >= 44 ? (
              <button
                type="button"
                className="block h-6.5 max-w-full truncate px-2 text-left text-xs font-medium text-muted-foreground hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:outline-none"
                title={`${column.season.name}, ${column.season.startAge} to ${column.season.endAge}`}
                onClick={() => onShowGroup(column.key)}
              >
                {column.season.name}
              </button>
            ) : (
              <p className="h-6.5 truncate px-1.5 text-xs leading-6.5 text-muted-foreground/60">
                {!column.season && width >= 64 ? 'No season' : ''}
              </p>
            )}
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5 px-[3px]">
              {shown.map((item) => (
                <li key={item.id} className="min-w-0">
                  <Chip
                    item={item}
                    width={chips}
                    selected={item.id === selectedId}
                    onClick={() => onSelect(item.id === selectedId ? null : item.id)}
                  />
                </li>
              ))}
              {overflow && (
                <li>
                  <button
                    type="button"
                    className="flex h-7 w-full items-center justify-center truncate rounded-md text-xs text-muted-foreground hover:bg-foreground/10 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    title={`See all ${column.items.length} in the list`}
                    onClick={() => onShowGroup(column.season ? column.key : 'other')}
                  >
                    +{column.items.length - shown.length}
                    {chips >= CHIP_NAME_MIN && ' more'}
                  </button>
                </li>
              )}
            </ul>
          </div>
        )
      })}
      {columns.every((c) => c.items.length === 0) && (
        <p
          className="pointer-events-none absolute text-xs text-muted-foreground"
          style={{ left: 8, top: LANE_HEADER + 6 }}
        >
          Experiences with a season or an age show up here.
        </p>
      )}
      {retiredAge !== null && (
        <div
          className="pointer-events-none absolute inset-y-0 border-l border-dashed border-muted-foreground/60"
          style={{ left: scale.x(retiredAge - 0.5) }}
          aria-hidden
        />
      )}
      {age !== null && (
        <div
          className="pointer-events-none absolute inset-y-0 w-px bg-foreground/50"
          style={{ left: scale.x(age) }}
          aria-hidden
        />
      )}
    </div>
  )
}

/** One experience in a season's column: its mark, then its age and name as room allows. */
function Chip({
  item,
  width,
  selected,
  onClick,
}: {
  item: LaneItem
  width: number
  selected: boolean
  onClick: () => void
}) {
  const label = `${item.title}, ${ageText(item)}${item.done ? ', done' : ''}`
  const ages =
    item.startAge === item.endAge ? `${item.startAge}` : `${item.startAge}–${item.endAge}`
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'flex h-7 w-full min-w-0 items-center gap-1.5 rounded-md border px-1.5 text-left text-xs shadow-[0_1px_2px_oklch(0_0_0/25%)] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        width < CHIP_AGE_MIN && 'justify-center px-0',
        selected
          ? 'border-experience/70 bg-experience/20 text-foreground'
          : 'border-border bg-card hover:border-experience/40 hover:bg-[color-mix(in_oklab,var(--experience)_6%,var(--card))]',
        item.done && !selected && 'opacity-60',
      )}
    >
      <span
        className={cn(
          'shrink-0 rounded-full',
          item.startAge === item.endAge ? 'size-2' : 'h-1.5 w-3',
          item.approximate ? 'border-[1.5px] border-experience' : 'bg-experience',
        )}
        aria-hidden
      />
      {width >= CHIP_AGE_MIN && (
        <span
          className={cn(
            'shrink-0 tabular-nums',
            selected ? 'text-foreground/75' : 'text-muted-foreground',
          )}
        >
          {ages}
        </span>
      )}
      {width >= CHIP_NAME_MIN && <span className="min-w-0 truncate">{item.title}</span>}
    </button>
  )
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

/** Scrolls the years so an x is in view, a little in from the edge, if it isn't. */
function reveal(element: HTMLElement | null, x: number) {
  if (!element) return
  const edge = 48
  if (x < element.scrollLeft + edge || x > element.scrollLeft + element.clientWidth - edge) {
    element.scrollTo({ left: x - element.clientWidth / 3, behavior: 'smooth' })
  }
}

/** "Peaks at $2M at 64 · $400K left at 92", or "$3M left at 92, still climbing". */
function peakText({ peak, endingCents }: Projection['summary'], endAge: number): string {
  const left = `${formatCentsCompact(endingCents)} left at ${endAge}`
  return peak.age === endAge
    ? `${left}, still climbing`
    : `Peaks at ${formatCentsCompact(peak.balanceCents)} at ${peak.age} · ${left}`
}

/** The ages from first through last. */
const range0 = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => first + i)

/** "at 33", "counted at 33", or "ages 35 to 44". */
function ageText(item: LaneItem): string {
  if (item.startAge !== item.endAge) return `ages ${item.startAge} to ${item.endAge}`
  return item.approximate ? `counted at ${item.startAge}` : `at ${item.startAge}`
}

/**
 * Where the picked experience's name goes on the curve: above its first
 * year, kept inside the plot, and anchored to the side with more room.
 */
function selectionLabel(
  item: LaneItem,
  scale: Scale,
  at: (age: number) => number,
  plot: { left: number; top: number; width: number },
) {
  const x = scale.x(item.startAge)
  const y = Math.max(scale.y(at(item.startAge)) - 14, plot.top + 2)
  const share = (x - plot.left) / Math.max(plot.width, 1)
  const anchor = share < 0.2 ? 'start' : share > 0.8 ? 'end' : 'middle'
  return { x: anchor === 'start' ? x - 6 : anchor === 'end' ? x + 6 : x, y, anchor } as const
}
