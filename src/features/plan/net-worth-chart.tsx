import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type DotItemDotProps,
  type TooltipContentProps,
} from 'recharts'

import { formatCents, formatCentsCompact } from '@/lib/money'

import type { ChartPoint } from './chart-data'

interface NetWorthChartProps {
  points: ChartPoint[]
  floorCents: number
  peak: { age: number; balanceCents: number }
}

// Marks follow the data-viz guidelines: a 2px line over a 10% wash, solid
// hairline grid, dashed reference line for the floor, 8px markers with a
// 2px ring in the card color, and the peak as the one direct label.
const ink = { secondary: 'var(--muted-foreground)', primary: 'var(--foreground)' }
const tick = { fill: ink.secondary, fontSize: 12 }

/** Your portfolio balance at each age, with experiences marked. Loaded lazily. */
export function NetWorthChart({ points, floorCents, peak }: NetWorthChartProps) {
  const hasExperiences = points.some((p) => p.experiences.length > 0)
  const compactAxis = points.some((p) => Math.abs(p.balanceCents) >= 1_000_000)

  // An experience marker on the line; other years draw nothing.
  const renderDot = ({ cx, cy, index }: DotItemDotProps) =>
    points[index]?.experiences.length && cx !== undefined && cy !== undefined ? (
      <circle
        key={`experience-${index}`}
        cx={cx}
        cy={cy}
        r={4.5}
        fill="var(--viz-experience)"
        stroke="var(--card)"
        strokeWidth={2}
      />
    ) : (
      <g key={`year-${index}`} />
    )

  return (
    <figure className="grid gap-2">
      {hasExperiences && (
        <figcaption className="flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-(--viz-balance)" aria-hidden />
            Portfolio balance
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-(--viz-experience)" aria-hidden />
            Experience
          </span>
        </figcaption>
      )}
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 28, right: 16, bottom: 0, left: 0 }}>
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
                />
              )}
            />
            {floorCents > 0 && (
              <ReferenceLine
                y={floorCents}
                ifOverflow="extendDomain"
                stroke={ink.secondary}
                strokeWidth={1.5}
                strokeDasharray="6 4"
                label={{
                  value: `Floor ${formatCentsCompact(floorCents)}`,
                  position: 'insideBottomRight',
                  fill: ink.secondary,
                  fontSize: 12,
                }}
              />
            )}
            <Area
              type="linear"
              dataKey="balanceCents"
              stroke="var(--viz-balance)"
              strokeWidth={2}
              fill="var(--viz-balance)"
              fillOpacity={0.1}
              dot={renderDot}
              activeDot={{
                r: 4,
                fill: 'var(--viz-balance)',
                stroke: 'var(--card)',
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
            <ReferenceDot
              x={peak.age}
              y={peak.balanceCents}
              r={4}
              fill="var(--viz-balance)"
              stroke="var(--card)"
              strokeWidth={2}
              label={{
                value: `Peak ${formatCentsCompact(peak.balanceCents)} at ${peak.age}`,
                position: peakLabelPosition(points, peak.age),
                fill: ink.primary,
                fontSize: 12,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}

/** Keeps the peak label inside the plot when the peak is near either edge. */
function peakLabelPosition(points: ChartPoint[], peakAge: number) {
  const index = points.findIndex((p) => p.age === peakAge)
  const share = points.length > 1 ? index / (points.length - 1) : 0.5
  return share < 0.15 ? 'insideTopLeft' : share > 0.85 ? 'insideTopRight' : 'top'
}

/** The balance leads; the age and any experiences that year follow. */
function ChartTooltip({ point }: { point: ChartPoint | undefined }) {
  if (!point) return null
  return (
    <div className="grid gap-1 rounded-md border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="font-semibold">{formatCents(point.balanceCents)}</p>
      <p className="text-xs text-muted-foreground">End of age {point.age}</p>
      {point.experiences.map((experience) => (
        <p key={experience.id} className="flex items-center gap-1.5 text-xs">
          <span className="size-2 rounded-full bg-(--viz-experience)" aria-hidden />
          {experience.title} · {formatCents(experience.costCents)}
        </p>
      ))}
    </div>
  )
}
