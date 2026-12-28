import type { TaxTreatment } from '@/engine'

import type { ChartPoint } from './chart-data'

/** The ages and amounts the plot shows. Animated, so it can sit between two targets. */
export interface View {
  fromAge: number
  toAge: number
  minCents: number
  maxCents: number
}

/** Everything the chart animates: the view, and each year's amounts. */
export interface Frame {
  view: View
  ages: number[]
  byTax: Record<TaxTreatment, number[]>
  /** The safety cushion at the end of each year. */
  floor: number[]
}

export interface Plot {
  left: number
  top: number
  width: number
  height: number
}

// Room for the peak label above, two-line age and year ticks below, and
// dollar labels on the left.
export const margin = { top: 28, right: 20, bottom: 40, left: 60 }

export function plotArea(width: number, height: number): Plot {
  return {
    left: margin.left,
    top: margin.top,
    width: Math.max(0, width - margin.left - margin.right),
    height: Math.max(0, height - margin.top - margin.bottom),
  }
}

/** Maps ages and cents to pixels in the plot, and a pixel back to an age. */
export function scales(view: View, plot: Plot) {
  const ageSpan = Math.max(view.toAge - view.fromAge, 1e-9)
  const centsSpan = Math.max(view.maxCents - view.minCents, 1e-9)
  return {
    x: (age: number) => plot.left + ((age - view.fromAge) / ageSpan) * plot.width,
    y: (cents: number) => plot.top + (1 - (cents - view.minCents) / centsSpan) * plot.height,
    ageAt: (px: number) => view.fromAge + ((px - plot.left) / Math.max(plot.width, 1)) * ageSpan,
  }
}

/**
 * Widens a range to round tick steps (1, 2, 2.5 or 5 times a power of ten)
 * with about `count` steps between the ends, and lists the ticks.
 */
export function niceTicks(min: number, max: number, count = 4) {
  if (max <= min) max = min + 100_000
  const rough = (max - min) / count
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * power >= rough) ?? 10) * power
  const first = Math.floor(min / step)
  const last = Math.ceil(max / step)
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step)
  return { min: first * step, max: last * step, ticks }
}

/** Age ticks at a round step (1, 2, 5, 10 or 20 years) that leaves at least `minGap` pixels between labels. */
export function ageTicks(fromAge: number, toAge: number, plotWidth: number, minGap = 48): number[] {
  const span = Math.max(toAge - fromAge, 1)
  const step = [1, 2, 5, 10, 20].find((s) => (s / span) * plotWidth >= minGap) ?? 20
  const ticks: number[] = []
  for (let age = Math.ceil(fromAge / step) * step; age <= toAge; age += step) ticks.push(age)
  return ticks
}

export interface Band<K extends string = TaxTreatment> {
  key: K
  lower: number[]
  upper: number[]
}

/**
 * Stacks the groups year by year, in the order given: positive amounts
 * upward from zero and negative ones downward, so an overdrawn account
 * shows below the line instead of cancelling out the others.
 */
export function stackBands<K extends string>(
  byKey: Record<K, number[]>,
  keys: readonly K[],
): Band<K>[] {
  const length = keys.length > 0 ? byKey[keys[0]].length : 0
  const above = new Array<number>(length).fill(0)
  const below = new Array<number>(length).fill(0)
  return keys.map((key) => {
    const lower: number[] = []
    const upper: number[] = []
    byKey[key].forEach((cents, i) => {
      const base = cents >= 0 ? above : below
      lower.push(base[i])
      base[i] += cents
      upper.push(base[i])
    })
    return { key, lower, upper }
  })
}

/** Each year's total across the groups. */
export function totals(byTax: Record<TaxTreatment, number[]>): number[] {
  return byTax.taxable.map((cents, i) => cents + byTax.preTax[i] + byTax.roth[i])
}

/**
 * The frame a range should end up at: every year's amounts, and a view
 * that fits the years in range, with room for the cushion when it's shown
 * and for any totals to compare with.
 */
export function targetFrame(
  points: ChartPoint[],
  range: { fromAge: number; toAge: number },
  showCushion: boolean,
  /** Other totals the view must fit, such as the plan before an edit. */
  compare?: { ages: number[]; totals: number[] },
) {
  const byTax = {
    taxable: points.map((p) => p.taxableCents),
    preTax: points.map((p) => p.preTaxCents),
    roth: points.map((p) => p.rothCents),
  }
  const bands = stackBands(byTax, ['taxable', 'preTax', 'roth'])
  let low = 0
  let high = 0
  points.forEach((point, i) => {
    if (point.age < range.fromAge || point.age > range.toAge) return
    for (const band of bands) {
      low = Math.min(low, band.lower[i], band.upper[i])
      high = Math.max(high, band.lower[i], band.upper[i])
    }
    if (showCushion) high = Math.max(high, point.floorCents)
  })
  compare?.ages.forEach((age, i) => {
    if (age < range.fromAge || age > range.toAge) return
    low = Math.min(low, compare.totals[i])
    high = Math.max(high, compare.totals[i])
  })
  const y = niceTicks(low, high)
  const frame: Frame = {
    view: {
      fromAge: range.fromAge,
      toAge: Math.max(range.toAge, range.fromAge + 1),
      minCents: y.min,
      maxCents: y.max,
    },
    ages: points.map((p) => p.age),
    byTax,
    floor: points.map((p) => p.floorCents),
  }
  return { frame, yTicks: y.ticks }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixAll = (a: number[], b: number[], t: number) => b.map((value, i) => mix(a[i], value, t))

/**
 * The frame `t` of the way from one frame to another (0 to 1). The view
 * always moves smoothly; the amounts do only when both frames cover the same
 * years, and otherwise jump to the new ones.
 */
export function mixFrames(from: Frame, to: Frame, t: number): Frame {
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
    byTax: {
      taxable: mixAll(from.byTax.taxable, to.byTax.taxable, t),
      preTax: mixAll(from.byTax.preTax, to.byTax.preTax, t),
      roth: mixAll(from.byTax.roth, to.byTax.roth, t),
    },
    floor: mixAll(from.floor, to.floor, t),
  }
}

const round = (n: number) => Math.round(n * 10) / 10

/** An SVG path through points, as a line. */
export function linePath(xs: number[], ys: number[]): string {
  return xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${round(x)},${round(ys[i])}`).join('')
}

/** An SVG path for the area between two lines, closed. */
export function areaPath(xs: number[], lower: number[], upper: number[]): string {
  if (xs.length === 0) return ''
  const back = xs.map((x, i) => `L${round(x)},${round(lower[i])}`).reverse()
  return `${linePath(xs, upper)}${back.join('')}Z`
}
