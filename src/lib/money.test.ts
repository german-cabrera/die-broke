import { describe, expect, it } from 'vitest'

import { centsToInput, formatCents, formatCentsCompact, formatDollars, parseDollars } from './money'

describe('parseDollars', () => {
  it.each([
    ['80', 8000],
    ['$80', 8000],
    ['1,250.50', 125050],
    ['0.5', 50],
    ['  12.34  ', 1234],
    ['0', 0],
  ])('parses %j as %i cents', (input, cents) => {
    expect(parseDollars(input)).toBe(cents)
  })

  it.each(['', 'abc', '-5', '1.234', '1.', '.5', '12abc'])('rejects %j', (input) => {
    expect(parseDollars(input)).toBeNull()
  })

  it('avoids floating-point rounding errors', () => {
    // 0.29 * 100 is 28.999999999999996 in floating point
    expect(parseDollars('0.29')).toBe(29)
  })
})

describe('formatCents', () => {
  it('drops the cents for whole-dollar amounts', () => {
    expect(formatCents(450000)).toBe('$4,500')
  })

  it('shows the cents otherwise', () => {
    expect(formatCents(8050)).toBe('$80.50')
  })
})

describe('centsToInput', () => {
  it.each([
    [450_000, '4500'],
    [8_050, '80.50'],
    [5, '0.05'],
    [0, '0'],
    [123_456_789_012_345, '1234567890123.45'],
  ])('shows %j as %j', (cents, expected) => {
    expect(centsToInput(cents)).toBe(expected)
  })

  it('round-trips with parseDollars', () => {
    for (const cents of [0, 5, 8_050, 450_000, 99_999_999]) {
      expect(parseDollars(centsToInput(cents))).toBe(cents)
    }
  })
})

describe('formatDollars', () => {
  it.each([
    [28_012_950, '$280,130'],
    [8_049, '$80'],
    [-500_000, '-$5,000'],
    [-40, '$0'],
  ])('formats %j as %j', (cents, expected) => {
    expect(formatDollars(cents)).toBe(expected)
  })
})

describe('formatCentsCompact', () => {
  it.each([
    [945_000, '$9,450'],
    [1_000_000, '$10K'],
    [45_000_000, '$450K'],
    [92_990_000, '$929.9K'],
    [125_000_000, '$1.25M'],
    [-125_000_000, '-$1.25M'],
    [140_652_300, '$1.41M'],
    [200_000_000, '$2M'],
    [-40, '$0'],
  ])('formats %j as %j', (cents, expected) => {
    expect(formatCentsCompact(cents)).toBe(expected)
  })

  it('can make small amounts compact too, for an axis', () => {
    expect(formatCentsCompact(500_000, { always: true })).toBe('$5K')
    expect(formatCentsCompact(0, { always: true })).toBe('$0')
  })
})
