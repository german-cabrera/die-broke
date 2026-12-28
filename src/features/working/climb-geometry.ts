import { linePath, niceTicks, stackBands, type View } from '@/features/plan/chart-geometry'

import type { SourceKey, Sources } from './climb'

export const sourceKeys = [
  'had',
  'saved',
  'growth',
  'short',
] as const satisfies readonly SourceKey[]

/** Everything the climb chart animates: the view, and each year's parts. */
export interface ClimbFrame {
  view: View
  ages: number[]
  parts: Record<SourceKey, number[]>
  /** The safety cushion at the end of each year. */
  floor: number[]
}

export interface ClimbSeries {
  ages: number[]
  /** Where each year's ending balance came from. */
  sources: Sources[]
  floor: number[]
}

/** Each year's parts, one list a part. */
export function partsOf(sources: Sources[]): Record<SourceKey, number[]> {
  return {
    had: sources.map((s) => s.had),
    saved: sources.map((s) => s.saved),
    growth: sources.map((s) => s.growth),
    short: sources.map((s) => s.short),
  }
}

/** Each year's balance: its parts added up. */
export function partTotals(parts: Record<SourceKey, number[]>): number[] {
  return parts.had.map((cents, i) => cents + parts.saved[i] + parts.growth[i] + parts.short[i])
}

export interface SourceBand {
  key: SourceKey
  lower: number[]
  upper: number[]
  /** The years its top line is drawn: all of them, except for short. */
  drawn: boolean[]
}

/**
 * The parts as bands: what you had, saved and grew stacked up from zero,
 * and short hanging below it. Each line shows only around the years its
 * side of zero has money, so none runs along the axis or the others.
 */
export function sourceBands(
  parts: Record<SourceKey, number[]>,
  keys: readonly SourceKey[],
): SourceBand[] {
  const short = parts.short
  const near = (test: (i: number) => boolean) =>
    short.map((_, i) => test(i - 1) || test(i) || test(i + 1))
  const has = near((i) => (parts.had[i] ?? 0) + (parts.saved[i] ?? 0) + (parts.growth[i] ?? 0) > 0)
  const bands: SourceBand[] = stackBands(
    parts,
    keys.filter((key) => key !== 'short'),
  ).map((band) => ({ ...band, drawn: has }))
  if (!keys.includes('short')) return bands
  bands.push({
    key: 'short',
    lower: short.map(() => 0),
    upper: short,
    drawn: near((i) => (short[i] ?? 0) < 0),
  })
  return bands
}

/** An SVG path through the points that are drawn, a separate line for each run of them. */
export function linePathWhere(xs: number[], ys: number[], drawn: boolean[]): string {
  const runs: number[][] = []
  drawn.forEach((on, i) => {
    if (!on) return
    if (i > 0 && drawn[i - 1]) runs[runs.length - 1].push(i)
    else runs.push([i])
  })
  return runs
    .map((run) =>
      linePath(
        run.map((i) => xs[i]),
        run.map((i) => ys[i]),
      ),
    )
    .join('')
}

/**
 * The frame a range should end up at: every year's parts, and a view that
 * fits the years in range, with room for the cushion when it's shown and
 * for any totals to compare with, such as your number.
 */
export function climbFrame(
  series: ClimbSeries,
  range: { fromAge: number; toAge: number },
  showCushion: boolean,
  compare?: { ages: number[]; totals: number[] },
) {
  const parts = partsOf(series.sources)
  const bands = sourceBands(parts, sourceKeys)
  let low = 0
  let high = 0
  series.ages.forEach((age, i) => {
    if (age < range.fromAge || age > range.toAge) return
    for (const band of bands) {
      low = Math.min(low, band.lower[i], band.upper[i])
      high = Math.max(high, band.lower[i], band.upper[i])
    }
    if (showCushion) high = Math.max(high, series.floor[i])
  })
  compare?.ages.forEach((age, i) => {
    if (age < range.fromAge || age > range.toAge) return
    low = Math.min(low, compare.totals[i])
    high = Math.max(high, compare.totals[i])
  })
  const y = niceTicks(low, high)
  const frame: ClimbFrame = {
    view: {
      fromAge: range.fromAge,
      toAge: Math.max(range.toAge, range.fromAge + 1),
      minCents: y.min,
      maxCents: y.max,
    },
    ages: series.ages,
    parts,
    floor: series.floor,
  }
  return { frame, yTicks: y.ticks }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixAll = (a: number[], b: number[], t: number) => b.map((value, i) => mix(a[i], value, t))

/**
 * The frame `t` of the way from one frame to another (0 to 1). The view
 * always moves smoothly; the parts do only when both frames cover the same
 * years, and otherwise jump to the new ones.
 */
export function mixClimbFrames(from: ClimbFrame, to: ClimbFrame, t: number): ClimbFrame {
  const view: View = {
    fromAge: mix(from.view.fromAge, to.view.fromAge, t),
    toAge: mix(from.view.toAge, to.view.toAge, t),
    minCents: mix(from.view.minCents, to.view.minCents, t),
    maxCents: mix(from.view.maxCents, to.view.maxCents, t),
  }
  const sameYears = from.ages.length === to.ages.length && from.ages[0] === to.ages[0]
  if (!sameYears) return { ...to, view }
  return {
    view,
    ages: to.ages,
    parts: {
      had: mixAll(from.parts.had, to.parts.had, t),
      saved: mixAll(from.parts.saved, to.parts.saved, t),
      growth: mixAll(from.parts.growth, to.parts.growth, t),
      short: mixAll(from.parts.short, to.parts.short, t),
    },
    floor: mixAll(from.floor, to.floor, t),
  }
}
