/** The ages and amounts the plot shows. Animated, so it can sit between two targets. */
export interface View {
  fromAge: number
  toAge: number
  minCents: number
  maxCents: number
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

export interface Band<K extends string> {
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
