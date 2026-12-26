import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts'

import { formatCentsCompact, formatDollars } from '@/lib/money'

import type { ChartPoint } from './chart-data'
import { taxGroups, type TaxGroup } from './tax-groups'

interface NetWorthChartProps {
  points: ChartPoint[]
  /** The legend entry for the safety cushion; leave out when there's none. */
  cushionLabel?: string
  peak: { age: number; balanceCents: number }
}

// Marks follow the data-viz guidelines: stacked bands with a 2px line over a
// light wash, a solid hairline grid, a dashed line for the safety cushion,
// 8px markers with a 2px ring in the card color, and the peak as the one
// direct label. Experiences are neutral ink, so the three colors mean only
// how money is taxed.
const ink = { secondary: 'var(--muted-foreground)', primary: 'var(--foreground)' }
const tick = { fill: ink.secondary, fontSize: 12 }
const centsKey = (group: TaxGroup) => `${group.key}Cents` as const

/** Your balance at each age, split by how it's taxed, with experiences marked. Loaded lazily. */
export function NetWorthChart({ points, cushionLabel, peak }: NetWorthChartProps) {
  // Only groups you have money in get a band and a legend entry.
  const groups = taxGroups.filter((group) => points.some((p) => p[centsKey(group)] !== 0))
  const experiencePoints = points.filter((p) => p.experiences.length > 0)
  const compactAxis = points.some((p) => Math.abs(p.balanceCents) >= 1_000_000)

  return (
    <figure className="grid gap-2">
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {groups.map((group) => (
          <span key={group.key} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: group.color }}
              aria-hidden
            />
            {group.label}
          </span>
        ))}
        {experiencePoints.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-foreground" aria-hidden />
            Experience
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
      </figcaption>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={points}
            stackOffset="sign"
            margin={{ top: 28, right: 16, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis
              dataKey="age"
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: 'var(--viz-axis)' }}
              minTickGap={24}
            />
            <YAxis
              width={64}
              tick={tick}
              tickLine={false}
              axisLine={false}
              tickFormatter={(cents: number) => formatCentsCompact(cents, { always: compactAxis })}
            />
            <Tooltip
              cursor={{ stroke: 'var(--viz-axis)', strokeWidth: 1 }}
              content={(props: TooltipContentProps) => (
                <ChartTooltip
                  point={props.active ? points.find((p) => p.age === props.label) : undefined}
                  groups={groups}
                  showCushion={cushionLabel !== undefined}
                />
              )}
            />
            {cushionLabel && (
              <Line
                type="linear"
                dataKey="floorCents"
                name="Safety cushion"
                stroke={ink.secondary}
                strokeWidth={1.5}
                strokeDasharray="6 4"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {groups.map((group) => (
              <Area
                key={group.key}
                stackId="balance"
                type="linear"
                dataKey={centsKey(group)}
                name={group.label}
                stroke={group.color}
                strokeWidth={2}
                fill={group.color}
                fillOpacity={0.15}
                activeDot={false}
                isAnimationActive={false}
              />
            ))}
            {experiencePoints.map((point) => (
              <ReferenceDot
                key={`experience-${point.age}`}
                x={point.age}
                y={point.balanceCents}
                r={4.5}
                fill={ink.primary}
                stroke="var(--card)"
                strokeWidth={2}
              />
            ))}
            <ReferenceDot
              x={peak.age}
              y={peak.balanceCents}
              r={4}
              fill="var(--card)"
              stroke={ink.primary}
              strokeWidth={2}
              label={{
                value: `Peak ${formatCentsCompact(peak.balanceCents)} at ${peak.age}`,
                position: peakLabelPosition(points, peak.age),
                fill: ink.primary,
                fontSize: 12,
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}

/** Puts the peak label beside its marker when the peak is near either edge, so it stays inside the plot. */
function peakLabelPosition(points: ChartPoint[], peakAge: number) {
  const index = points.findIndex((p) => p.age === peakAge)
  const share = points.length > 1 ? index / (points.length - 1) : 0.5
  return share < 0.15 ? 'right' : share > 0.85 ? 'left' : 'top'
}

/** The total leads; then the age, each band from the top of the stack down, and any experiences that year. */
function ChartTooltip({
  point,
  groups,
  showCushion,
}: {
  point: ChartPoint | undefined
  groups: readonly TaxGroup[]
  showCushion: boolean
}) {
  if (!point) return null
  return (
    <div className="grid gap-1 rounded-md border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="font-semibold">{formatDollars(point.balanceCents)}</p>
      <p className="text-xs text-muted-foreground">End of age {point.age}</p>
      {groups.length > 1 &&
        groups.toReversed().map((group) => (
          <p key={group.key} className="flex items-center gap-1.5 text-xs">
            <span
              className="h-0.5 w-3 rounded-full"
              style={{ backgroundColor: group.color }}
              aria-hidden
            />
            <span className="font-medium">{formatDollars(point[centsKey(group)])}</span>
            <span className="text-muted-foreground">{group.label}</span>
          </p>
        ))}
      {point.experiences.map((experience) => (
        <p key={experience.id} className="flex items-center gap-1.5 text-xs">
          <span className="size-2 rounded-full bg-foreground" aria-hidden />
          {experience.title} · {formatDollars(experience.costCents)}
        </p>
      ))}
      {showCushion && (
        <p className="text-xs text-muted-foreground">
          Safety cushion {formatDollars(point.floorCents)}
        </p>
      )}
    </div>
  )
}
