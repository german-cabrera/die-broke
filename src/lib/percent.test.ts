import { describe, expect, it } from 'vitest'

import { fractionToInput, parsePercent } from './percent'

describe('parsePercent', () => {
  it.each([
    ['5', 0.05],
    ['4.5', 0.045],
    ['4.5%', 0.045],
    [' 22.55 % ', 0.2255],
    ['-1', -0.01],
    ['0', 0],
  ])('parses %j', (input, expected) => {
    expect(parsePercent(input)).toBeCloseTo(expected, 10)
  })

  it.each(['', 'abc', '5.555', '1e2', '5%%', '--1'])('rejects %j', (input) => {
    expect(parsePercent(input)).toBeNull()
  })
})

describe('fractionToInput', () => {
  it.each([
    [0.05, '5'],
    [0.07, '7'],
    [0.055, '5.5'],
    [0.2255, '22.55'],
    [-0.01, '-1'],
    [0, '0'],
  ])('shows %j as %j', (fraction, expected) => {
    expect(fractionToInput(fraction)).toBe(expected)
  })

  it('round-trips with parsePercent', () => {
    for (const text of ['5', '4.5', '22.55', '-1', '0.01']) {
      expect(fractionToInput(parsePercent(text) ?? NaN)).toBe(text)
    }
  })
})
