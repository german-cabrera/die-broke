import { describe, expect, it } from 'vitest'

import type { Sources } from './climb'
import {
  climbFrame,
  linePathWhere,
  mixClimbFrames,
  partsOf,
  partTotals,
  sourceBands,
} from './climb-geometry'

const parts = (had: number, saved = 0, growth = 0, short = 0): Sources => ({
  had,
  saved,
  growth,
  short,
})

// Today's $100K, then saving and growth, then a year a withdrawal overdraws.
const series = {
  ages: [30, 31, 32, 33],
  sources: [
    parts(100_000_00, 20_000_00, 8_000_00),
    parts(100_000_00, 40_000_00, 30_000_00),
    parts(90_000_00, 50_000_00, 40_000_00),
    parts(0, 0, 0, -20_000_00),
  ],
  floor: [0, 0, 150_000_00, 0],
}

describe('climbFrame', () => {
  it('fits the view to the stacked parts of the years in range', () => {
    const { frame, yTicks } = climbFrame(series, { fromAge: 30, toAge: 31 }, false)

    expect(frame.view).toEqual({ fromAge: 30, toAge: 31, minCents: 0, maxCents: 200_000_00 })
    expect(yTicks).toEqual([0, 50_000_00, 100_000_00, 150_000_00, 200_000_00])
    expect(partTotals(frame.parts)).toEqual([128_000_00, 170_000_00, 180_000_00, -20_000_00])
  })

  it('makes room for the cushion, for totals to compare with, and below zero', () => {
    const cushion = climbFrame(series, { fromAge: 30, toAge: 32 }, true)
    const number = climbFrame(series, { fromAge: 30, toAge: 31 }, false, {
      ages: [31, 40],
      totals: [260_000_00, 900_000_00],
    })
    const overdrawn = climbFrame(series, { fromAge: 32, toAge: 33 }, false)

    expect(cushion.frame.view.maxCents).toBe(200_000_00)
    expect(number.frame.view.maxCents).toBe(300_000_00)
    expect(overdrawn.frame.view.minCents).toBe(-50_000_00)
  })
})

describe('mixClimbFrames', () => {
  const from = climbFrame(series, { fromAge: 30, toAge: 33 }, false).frame
  const to = climbFrame(
    { ...series, sources: series.sources.map((s) => parts(s.had, s.saved * 2, s.growth, s.short)) },
    { fromAge: 30, toAge: 31 },
    false,
  ).frame

  it('moves the view and the parts part of the way', () => {
    const half = mixClimbFrames(from, to, 0.5)

    expect(half.view.toAge).toBe(32)
    expect(half.parts.saved[0]).toBe(30_000_00)
    expect(half.parts.had[0]).toBe(100_000_00)
  })

  it('jumps to the new parts when the years differ', () => {
    const fewer = climbFrame(
      { ages: [30], sources: [parts(5_00)], floor: [0] },
      { fromAge: 30, toAge: 31 },
      false,
    ).frame

    expect(mixClimbFrames(from, fewer, 0.5).parts.had).toEqual([5_00])
  })
})

describe('sourceBands', () => {
  it('stacks what you had, saved and grew, and hangs short below zero', () => {
    const bands = sourceBands(partsOf(series.sources), ['had', 'saved', 'growth', 'short'])

    expect(bands.map((b) => [b.key, b.lower[1], b.upper[1]])).toEqual([
      ['had', 0, 100_000_00],
      ['saved', 100_000_00, 140_000_00],
      ['growth', 140_000_00, 170_000_00],
      ['short', 0, 0],
    ])
    expect(bands[3].upper[3]).toBe(-20_000_00)
  })

  it('draws each line only around the years its side of zero has money', () => {
    const [had, short] = sourceBands(partsOf(series.sources), ['had', 'short'])

    expect(had.drawn).toEqual([true, true, true, true])
    expect(short.drawn).toEqual([false, false, true, true])
    const later = sourceBands(partsOf([...series.sources, parts(0, 0, 0, -30_000_00)]), ['had'])
    expect(later[0].drawn).toEqual([true, true, true, true, false])
  })
})

describe('linePathWhere', () => {
  it('draws a separate line for each run of points', () => {
    expect(linePathWhere([0, 1, 2, 3, 4], [5, 5, 5, 5, 5], [true, true, false, true, true])).toBe(
      'M0,5L1,5M3,5L4,5',
    )
  })
})
