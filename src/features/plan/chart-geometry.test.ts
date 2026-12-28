import { describe, expect, it } from 'vitest'

import {
  ageTicks,
  areaPath,
  linePath,
  niceTicks,
  plotArea,
  scales,
  stackBands,
} from './chart-geometry'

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

describe('paths', () => {
  it('draws a line and a closed area', () => {
    expect(linePath([0, 10], [5, 6.04])).toBe('M0,5L10,6')
    expect(areaPath([0, 10], [20, 20], [5, 6])).toBe('M0,5L10,6L10,20L0,20Z')
  })
})
