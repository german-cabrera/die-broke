import { describe, expect, it } from 'vitest'

import { centsToInput, formatCents, parseDollars } from './money'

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
