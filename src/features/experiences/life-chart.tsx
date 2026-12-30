import { TriangleAlertIcon } from 'lucide-react'
import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'

import type { Experience, Season } from '@/data'
import { inflationFactor, toFutureCents, type Plan, type Projection } from '@/engine'
import {
  ageTicks,
  areaPath,
  linePath,
  niceTicks,
  plotArea,
  scales,
} from '@/features/plan/chart-geometry'
import { calendarYear, yearEvents } from '@/features/plan/year-facts'
import { formatCents, formatCentsCompact, formatDollars } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'
import { useElementSize } from '@/lib/use-element-size'
import { cn } from '@/lib/utils'

import { laneItems, laneSeasons, packRows, type LaneItem } from './lane'

const ink = { primary: 'var(--foreground)', secondary: 'var(--muted-foreground)' }
/** The lane's row of season names, and each row of experiences below it. */
const LANE_HEADER = 26
const LANE_ROW = 28
/** An experience's mark: a dot, or a bar as wide as its years. */
const MARK = 10
/** Roughly how wide 12px text is, a character at a time, and the most a label takes. */
const LABEL_CHAR = 7
const LABEL_MAX = 160
/** The narrowest plot with room for experience names in the lane. */
const LABELS_MIN_WIDTH = 420
const keySteps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -5,
  PageUp: 5,
}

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
  /** Shows a season in the list below. */
  onShowSeason: (id: string) => void
  thisYear: number
}

/**
 * Your whole life on one age axis: your money from now to the end of your
 * plan above, its climb, peak and spend-down, and the seasons of your life
 * below with your experiences placed in them. Picking an experience draws
 * your money without it, so the gap is what it costs over time.
 *
 * A readout follows the year you point at, drag to or reach with the arrow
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
  onShowSeason,
  thisYear,
}: LifeChartProps) {
  const id = useId()
  const [measure, size] = useElementSize()
  const [age, setAge] = useState<number | null>(null)
  const fromAge = plan.startAge
  const toAge = plan.endAge
  const { rows, summary } = projection
  const totals = rows.map((row) => row.endCents)

  const items = useMemo(
    () => laneItems(experiences, seasons, { fromAge, toAge }),
    [experiences, seasons, fromAge, toAge],
  )
  const bands = useMemo(() => laneSeasons(seasons, { fromAge, toAge }), [seasons, fromAge, toAge])
  const range = niceTicks(
    Math.min(0, ...totals, ...(without ?? [])),
    Math.max(...totals, ...(without ?? [])),
    4,
  )
  const view = { fromAge, toAge, minCents: range.min, maxCents: range.max }
  const plot = plotArea(size.width, size.height)
  const scale = scales(view, plot)
  const right = plot.left + plot.width
  const at = (a: number) => totals[a - fromAge] ?? 0

  // Lay the experiences out in rows, each with its name after its mark, or
  // before it near the right edge, so none overlap.
  const showLabels = plot.width >= LABELS_MIN_WIDTH
  const spans = items.map((item) => {
    const left = scale.x(item.startAge) - MARK / 2
    const markWidth = scale.x(item.endAge) - scale.x(item.startAge) + MARK
    const labelWidth = showLabels ? Math.min(item.title.length * LABEL_CHAR, LABEL_MAX) + 6 : 0
    const width = markWidth + labelWidth
    const flip = left + width > right + 16
    const start = flip ? left + markWidth - width : left
    return { item, start, end: start + width, width, markWidth, flip }
  })
  const rowOf = packRows(spans, 6)
  const placed = spans.map((span, i) => ({ ...span, row: rowOf[i] }))
  const laneRows = Math.max(1, ...placed.map((p) => p.row + 1))
  const laneHeight = LANE_HEADER + laneRows * LANE_ROW + 6

  const row = age === null ? undefined : rows[age - fromAge]
  const valueCents = row ? row.endCents : rows[0].startCents
  const withoutCents = age === null || !without ? null : without[age - fromAge]
  const year = age === null ? thisYear : calendarYear(age, fromAge, thisYear)
  const seasonNow =
    age === null ? undefined : bands.find((b) => b.startAge <= age && age <= b.endAge)
  const costOf = (itemId: string) => experiences.find((e) => e.id === itemId)?.costCents ?? 0
  const thisYearItems =
    age === null
      ? []
      : items.filter((item) => !item.done && item.startAge <= age && age <= item.endAge)
  const selected = items.find((item) => item.id === selectedId)

  const ageAt = (clientX: number, element: HTMLElement) => {
    const { left } = element.getBoundingClientRect()
    return clamp(Math.round(scale.ageAt(clientX - left)), fromAge, toAge)
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') event.currentTarget.setPointerCapture(event.pointerId)
    setAge(ageAt(event.clientX, event.currentTarget))
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' || event.currentTarget.hasPointerCapture(event.pointerId)) {
      setAge(ageAt(event.clientX, event.currentTarget))
    }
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
  }

  const curve = linePath(
    rows.map((r) => scale.x(r.age)),
    totals.map(scale.y),
  )
  const wash = areaPath(
    rows.map((r) => scale.x(r.age)),
    rows.map(() => scale.y(0)),
    totals.map(scale.y),
  )
  const withoutLine = without
    ? linePath(
        rows.map((r) => scale.x(r.age)),
        without.map(scale.y),
      )
    : null
  const cushion =
    plan.floorCents > 0
      ? linePath(
          rows.map((r) => scale.x(r.age)),
          rows.map((r) => scale.y(toFutureCents(plan.floorCents, r.age + 1, plan))),
        )
      : null
  const retires = plan.retirementAge > fromAge && plan.retirementAge <= toAge
  const retiredX = scale.x(plan.retirementAge - 0.5)
  // One-offs are dots on the curve; yearly ones a band along it, over their years.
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
  const bottom = plot.top + plot.height
  const peak = summary.peak
  const selectedLabel =
    selected && !selected.done ? selectionLabel(selected, scale, at, plot) : null
  const peakLabel = {
    x: clamp(scale.x(peak.age), plot.left + 60, right - 60),
    y: Math.max(scale.y(peak.balanceCents) - 12, 12),
  }
  // The peak's label gives way to the picked experience's when they'd overlap.
  const peakLabelled =
    !selectedLabel ||
    Math.abs(selectedLabel.x - peakLabel.x) > 150 ||
    Math.abs(selectedLabel.y - peakLabel.y) > 16
  const pillX = clamp(age === null ? 0 : scale.x(age), plot.left + 30, right - 30)

  return (
    <figure className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <p className="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">
              {age === null ? 'Today' : `Age ${age} · ${year}`}
            </span>
            {seasonNow && (
              <span className="rounded-full border px-2 text-xs">{seasonNow.season.name}</span>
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
          <p className="font-heading text-4xl font-semibold tracking-tight tabular-nums">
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
          {/* Always there, so pointing at a year never moves the chart under the pointer. */}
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
        <p className="text-xs text-muted-foreground sm:text-right">
          In each year's own dollars,
          <br className="hidden sm:inline" /> at {fractionToInput(plan.inflationRate)}% inflation
        </p>
      </div>

      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="w-3 border-t-2 border-foreground" aria-hidden />
          Your money
        </span>
        {counted.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-foreground" aria-hidden />
            Experience
          </span>
        )}
        {cushion && (
          <span className="flex items-center gap-1.5">
            <span
              className="w-3 border-t-[1.5px] border-dashed border-muted-foreground"
              aria-hidden
            />
            Safety cushion
          </span>
        )}
        {withoutLine && selected && (
          <span className="flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dotted border-foreground/60" aria-hidden />
            Without {selected.title}
          </span>
        )}
      </figcaption>

      <div>
        <div
          ref={measure}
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
          className="relative cursor-crosshair touch-pan-y rounded-md outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          style={{ height: 'clamp(240px, 42vh, 440px)' }}
        >
          {plot.width > 0 && (
            <svg
              width={size.width}
              height={size.height}
              className="absolute inset-0 block"
              aria-hidden
            >
              <defs>
                <clipPath id={`${id}-plot`}>
                  <rect x={plot.left - 8} y={0} width={plot.width + 16} height={size.height} />
                </clipPath>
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
              {range.ticks.map((tick) => (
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
              {ageTicks(fromAge, toAge, plot.width)
                .filter((tick) => age === null || Math.abs(scale.x(tick) - pillX) > 36)
                .map((tick) => (
                  <g key={tick} fill={ink.secondary} textAnchor="middle">
                    <text x={scale.x(tick)} y={bottom + 18} fontSize={12}>
                      {tick}
                    </text>
                    <text x={scale.x(tick)} y={bottom + 32} fontSize={10.5} fillOpacity={0.7}>
                      {calendarYear(tick, fromAge, thisYear)}
                    </text>
                  </g>
                ))}

              <g clipPath={`url(#${id}-plot)`}>
                <path d={wash} fill={ink.primary} fillOpacity={0.06} />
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
                    stroke={ink.primary}
                    strokeOpacity={item.id === selectedId ? 0.35 : 0.18}
                    strokeWidth={item.id === selectedId ? 10 : 7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
                <path
                  d={curve}
                  fill="none"
                  stroke={ink.primary}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
                {oneOffAges.map((a) => (
                  <circle
                    key={a}
                    cx={scale.x(a)}
                    cy={scale.y(at(a))}
                    r={4}
                    fill={ink.primary}
                    stroke="var(--card)"
                    strokeWidth={2}
                  />
                ))}
                {selected && !selected.done && selected.startAge === selected.endAge && (
                  <circle
                    cx={scale.x(selected.startAge)}
                    cy={scale.y(at(selected.startAge))}
                    r={6.5}
                    fill={ink.primary}
                    stroke="var(--card)"
                    strokeWidth={2.5}
                  />
                )}
                <circle
                  cx={scale.x(peak.age)}
                  cy={scale.y(peak.balanceCents)}
                  r={4}
                  fill="var(--card)"
                  stroke={ink.primary}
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
                {selectedLabel && selected && (
                  <text
                    x={selectedLabel.x}
                    y={selectedLabel.y}
                    textAnchor={selectedLabel.anchor}
                    fill={ink.primary}
                    fontSize={12}
                    fontWeight={600}
                    stroke="var(--card)"
                    strokeWidth={4}
                    paintOrder="stroke"
                  >
                    {selected.title}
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
                  <rect
                    x={pillX - 30}
                    y={bottom + 4}
                    width={60}
                    height={32}
                    rx={6}
                    fill={ink.primary}
                  />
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
                  <text
                    x={pillX}
                    y={bottom + 31}
                    textAnchor="middle"
                    fill="var(--card)"
                    fontSize={10.5}
                  >
                    {year}
                  </text>
                </g>
              )}
            </svg>
          )}
        </div>

        {plot.width > 0 && (
          <div
            className="relative mt-1"
            style={{ height: laneHeight }}
            onPointerMove={(event) =>
              event.pointerType === 'mouse' && setAge(ageAt(event.clientX, event.currentTarget))
            }
            onPointerLeave={(event) => event.pointerType === 'mouse' && setAge(null)}
          >
            <h3 className="sr-only">Your seasons and experiences</h3>
            {bands.map((band, i) => {
              const left = Math.max(scale.x(band.startAge - 0.5), plot.left)
              const width = Math.min(scale.x(band.endAge + 0.5), right) - left
              return (
                <div
                  key={band.season.id}
                  className={cn(
                    'absolute inset-y-0 rounded-md',
                    i % 2 === 0 ? 'bg-foreground/[0.05]' : 'bg-foreground/[0.09]',
                  )}
                  // A 2px gap between seasons.
                  style={{ left: left + 1, width: Math.max(0, width - 2) }}
                >
                  {width >= 44 && (
                    <button
                      type="button"
                      className="block max-w-full truncate px-1.5 pt-1 text-left text-xs text-muted-foreground hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:outline-none"
                      title={`${band.season.name}, ${band.season.startAge} to ${band.season.endAge}`}
                      onClick={() => onShowSeason(band.season.id)}
                    >
                      {band.season.name}
                    </button>
                  )}
                </div>
              )
            })}
            {retires && (
              <div
                className="pointer-events-none absolute inset-y-0 border-l border-dashed border-muted-foreground/60"
                style={{ left: retiredX }}
                aria-hidden
              />
            )}
            {placed.length === 0 && (
              <p
                className="absolute text-xs text-muted-foreground"
                style={{ left: plot.left + 8, top: LANE_HEADER + 6 }}
              >
                Experiences with a season or an age show up here.
              </p>
            )}
            {placed.map(({ item, start, width, markWidth, flip, row: laneRow }) => {
              const isSelected = item.id === selectedId
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${item.title}, ${ageText(item)}`}
                  title={`${item.title}, ${ageText(item)}`}
                  onClick={() => onSelect(isSelected ? null : item.id)}
                  className={cn(
                    'absolute flex h-6 items-center gap-1.5 rounded-md text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                    flip && 'flex-row-reverse',
                    item.done && 'opacity-50',
                    isSelected ? 'font-semibold' : 'hover:bg-foreground/10',
                  )}
                  style={{ left: start, top: LANE_HEADER + laneRow * LANE_ROW, width }}
                >
                  <span
                    className={cn(
                      'shrink-0 rounded-full',
                      item.approximate ? 'border-2 border-foreground bg-card' : 'bg-foreground',
                      isSelected && 'ring-2 ring-foreground ring-offset-2 ring-offset-card',
                    )}
                    style={{ width: markWidth, height: item.startAge === item.endAge ? MARK : 8 }}
                    aria-hidden
                  />
                  {showLabels && (
                    <span className={cn('min-w-0 truncate', flip && 'text-right')}>
                      {item.title}
                    </span>
                  )}
                </button>
              )
            })}
            {age !== null && (
              <div
                className="pointer-events-none absolute inset-y-0 w-px bg-foreground/50"
                style={{ left: scale.x(age) }}
                aria-hidden
              />
            )}
          </div>
        )}
      </div>
    </figure>
  )
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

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

/** "at 33", "around 33", or "ages 35 to 44". */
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
  scale: ReturnType<typeof scales>,
  at: (age: number) => number,
  plot: ReturnType<typeof plotArea>,
) {
  const x = scale.x(item.startAge)
  const y = Math.max(scale.y(at(item.startAge)) - 14, plot.top + 2)
  const share = (x - plot.left) / Math.max(plot.width, 1)
  const anchor =
    share < 0.2 ? ('start' as const) : share > 0.8 ? ('end' as const) : ('middle' as const)
  return { x: anchor === 'start' ? x - 6 : anchor === 'end' ? x + 6 : x, y, anchor }
}
