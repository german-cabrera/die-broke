import { describe, expect, it } from 'vitest'

import { ageField, dollarsField, optionalAgeField, percentField } from './form-fields'

describe('form fields', () => {
  it('turns dollars into cents', () => {
    expect(dollarsField.parse('1,250.50')).toBe(125_050)
    expect(dollarsField.safeParse('-5').error?.issues[0].message).toBe(
      'Enter an amount like 4500 or 1,250.50',
    )
  })

  it('turns percents into fractions within a range', () => {
    const rate = percentField(0, 99)

    expect(rate.parse('22')).toBeCloseTo(0.22, 10)
    expect(rate.safeParse('100').error?.issues[0].message).toBe('Enter a percent from 0 to 99')
    expect(rate.safeParse('-1').success).toBe(false)
  })

  it('accepts whole ages from 0 to 120', () => {
    expect(ageField.parse(' 35 ')).toBe(35)
    expect(ageField.safeParse('121').success).toBe(false)
    expect(ageField.safeParse('35.5').success).toBe(false)
    expect(ageField.safeParse('').success).toBe(false)
  })

  it('treats a blank optional age as none', () => {
    expect(optionalAgeField.parse('  ')).toBeNull()
    expect(optionalAgeField.parse('40')).toBe(40)
    expect(optionalAgeField.safeParse('forty').success).toBe(false)
  })
})
