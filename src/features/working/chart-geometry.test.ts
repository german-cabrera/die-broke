import { describe, expect, it } from 'vitest'

import type { ChartPoint } from '@/features/plan/chart-data'

import {
  ageTicks,
  areaPath,
  linePath,
  mixFrames,
  niceTicks,
  plotArea,
  scales,
  stackBands,
  targetFrame,
  type Frame,
} from './chart-geometry'

const point = (age: number, taxable: number, preTax = 0, roth = 0, floor = 0): ChartPoint => ({
  age,
  balanceCents: taxable + preTax + roth,
  taxableCents: taxable,
  preTaxCents: preTax,
  rothCents: roth,
  floorCents: floor,
  experiences: [],
})

describe('niceTicks', () => {
  it('widens a range to round steps', () => {
    expect(niceTicks(0, 1_528_367_00)).toEqual({
      min: 0,
      max: 2_000_000_00,
      ticks: [0, 500_000_00, 1_000_000_00, 1_500_000_00, 2_000_000_00],
    })
  })

  it('reaches below zero when the range does', () => {
    const { min, max, ticks } = niceTicks(-30_000_00, 90_000_00)
    expect([min, max]).toEqual([-50_000_00, 100_000_00])
    expect(ticks).toContain(0)
  })

  it('gives an empty range some height', () => {
    expect(niceTicks(0, 0).max).toBeGreaterThan(0)
  })
})

describe('ageTicks', () => {
  it('picks the smallest round step that leaves room between labels', () => {
    expect(ageTicks(27, 90, 600)).toEqual([30, 40, 50, 60, 70, 80, 90])
    expect(ageTicks(27, 37, 600)).toEqual([27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37])
    expect(ageTicks(27, 90, 1400)).toEqual([30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90])
  })
})

describe('scales', () => {
  const plot = plotArea(460, 300)
  const view = { fromAge: 30, toAge: 40, minCents: 0, maxCents: 1000 }
  const { x, y, ageAt } = scales(view, plot)

  it('maps the view onto the plot', () => {
    expect(x(30)).toBe(plot.left)
    expect(x(40)).toBe(plot.left + plot.width)
    expect(y(0)).toBe(plot.top + plot.height)
    expect(y(1000)).toBe(plot.top)
  })

  it('maps a pixel back to an age', () => {
    expect(ageAt(x(34))).toBeCloseTo(34)
  })
})

describe('stackBands', () => {
  it('stacks positive amounts up and negative amounts down from zero', () => {
    const bands = stackBands({ taxable: [100, -50], preTax: [200, 300], roth: [0, -20] }, [
      'taxable',
      'preTax',
      'roth',
    ])
    expect(bands).toEqual([
      { key: 'taxable', lower: [0, 0], upper: [100, -50] },
      { key: 'preTax', lower: [100, 0], upper: [300, 300] },
      { key: 'roth', lower: [300, -50], upper: [300, -70] },
    ])
  })
})

describe('targetFrame', () => {
  const points = [point(27, 100_000_00), point(28, 400_000_00, 0, 0, 500_000_00), point(29, -10)]

  it('fits the view to the years in range', () => {
    const { frame } = targetFrame(points, { fromAge: 27, toAge: 27 }, false)
    expect(frame.view).toEqual({ fromAge: 27, toAge: 28, minCents: 0, maxCents: 100_000_00 })
    expect(frame.ages).toEqual([27, 28, 29])
  })

  it('makes room for the cushion when it is shown', () => {
    const shown = targetFrame(points, { fromAge: 27, toAge: 28 }, true).frame.view
    const hidden = targetFrame(points, { fromAge: 27, toAge: 28 }, false).frame.view
    expect(shown.maxCents).toBeGreaterThanOrEqual(500_000_00)
    expect(hidden.maxCents).toBeLessThan(500_000_00)
  })

  it('makes room for totals to compare with, in range', () => {
    const compare = { ages: [27, 28, 40], totals: [900_000_00, 0, 5_000_000_00] }
    const view = targetFrame(points, { fromAge: 27, toAge: 28 }, false, compare).frame.view
    expect(view.maxCents).toBeGreaterThanOrEqual(900_000_00)
    expect(view.maxCents).toBeLessThan(5_000_000_00)
  })

  it('reaches below zero for an overdrawn year', () => {
    expect(targetFrame(points, { fromAge: 27, toAge: 29 }, false).frame.view.minCents).toBeLessThan(
      0,
    )
  })
})

describe('mixFrames', () => {
  const frame = (fromAge: number, ages: number[], taxable: number[]): Frame => ({
    view: { fromAge, toAge: fromAge + 10, minCents: 0, maxCents: 100 },
    ages,
    byTax: { taxable, preTax: taxable.map(() => 0), roth: taxable.map(() => 0) },
    floor: taxable.map(() => 0),
  })

  it('moves the view and the amounts part of the way', () => {
    const mixed = mixFrames(frame(30, [30, 31], [0, 100]), frame(40, [30, 31], [100, 300]), 0.25)
    expect(mixed.view.fromAge).toBe(32.5)
    expect(mixed.byTax.taxable).toEqual([25, 150])
  })

  it('jumps to the new amounts when the years differ', () => {
    const to = frame(30, [30, 31, 32], [1, 2, 3])
    expect(mixFrames(frame(30, [30, 31], [0, 0]), to, 0.5).byTax).toBe(to.byTax)
  })
})

describe('paths', () => {
  it('draws a line and a closed area', () => {
    expect(linePath([0, 10], [5, 6.04])).toBe('M0,5L10,6')
    expect(areaPath([0, 10], [20, 20], [5, 6])).toBe('M0,5L10,6L10,20L0,20Z')
  })
})
