import { describe, expect, it } from 'vitest'

import { formatCents, parseDollars } from './money'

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
