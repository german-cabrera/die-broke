import { describe, expect, it } from 'vitest'

import {
  accountFormSchema,
  accountFormValues,
  incomeFormSchema,
  profileFormSchema,
  profileFormValues,
  spendingFormSchema,
  spendingFormValues,
} from './form-schemas'

const stamps = {
  id: '6f1c2b8e-3c4d-4e5f-8a9b-0c1d2e3f4a5b',
  userId: 'local',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

/** The message on a field, if the form doesn't parse. */
function errorOn(
  result: { error?: { issues: { path: PropertyKey[]; message: string }[] } },
  field: string,
) {
  return result.error?.issues.find((issue) => issue.path[0] === field)?.message
}

describe('profile form', () => {
  const typed = {
    birthDate: '1991-06-15',
    endAge: '95',
    floor: '50,000',
    target: '0',
    taxRate: '22.5',
  }

  it('turns what was typed into a stored profile', () => {
    expect(profileFormSchema.parse(typed)).toEqual({
      birthDate: '1991-06-15',
      endAge: 95,
      floorCents: 5_000_000,
      targetEndingCents: 0,
      taxRate: 0.225,
    })
  })

  it('requires a birth date in the past', () => {
    expect(errorOn(profileFormSchema.safeParse({ ...typed, birthDate: '' }), 'birthDate')).toBe(
      'Enter your birth date',
    )
    expect(
      errorOn(profileFormSchema.safeParse({ ...typed, birthDate: '2999-01-01' }), 'birthDate'),
    ).toBe("Can't be in the future")
  })

  it('requires the plan to end after your current age', () => {
    expect(errorOn(profileFormSchema.safeParse({ ...typed, endAge: '20' }), 'endAge')).toMatch(
      /^Must be over \d+, your age$/,
    )
  })

  it('starts empty, or from the saved profile', () => {
    expect(profileFormValues(null)).toEqual({
      birthDate: '',
      endAge: '95',
      floor: '0',
      target: '0',
      taxRate: '',
    })
    const saved = profileFormSchema.parse(typed)
    expect(profileFormValues({ ...stamps, ...saved })).toEqual({ ...typed, floor: '50000' })
  })
})

describe('account form', () => {
  it('turns what was typed into a stored account', () => {
    const typed = { name: ' 401k ', type: '401k', balance: '200000', expectedReturn: '5' } as const

    expect(accountFormSchema.parse(typed)).toEqual({
      name: '401k',
      type: '401k',
      balanceCents: 20_000_000,
      expectedReturn: 0.05,
    })
  })

  it('round-trips a saved account', () => {
    const account = {
      ...stamps,
      name: 'Cash',
      type: 'cash',
      balanceCents: 1_250_050,
      expectedReturn: 0.005,
    } as const

    expect(accountFormSchema.parse(accountFormValues(account))).toEqual({
      name: 'Cash',
      type: 'cash',
      balanceCents: 1_250_050,
      expectedReturn: 0.005,
    })
  })

  it('reports each bad field', () => {
    const result = accountFormSchema.safeParse({
      name: '',
      type: 'cash',
      balance: 'lots',
      expectedReturn: '80',
    })

    expect(errorOn(result, 'balance')).toBe('Enter an amount like 4500 or 1,250.50')
    expect(errorOn(result, 'expectedReturn')).toBe('Enter a percent from -50 to 50')
  })
})

describe('income and spending forms', () => {
  const income = { name: 'Salary', yearly: '90,000', startAge: '35', endAge: '55' }

  it('turns what was typed into a stored income', () => {
    expect(incomeFormSchema(95).parse(income)).toEqual({
      name: 'Salary',
      yearlyCents: 9_000_000,
      startAge: 35,
      endAge: 55,
    })
  })

  it('requires the start age at or before the end age', () => {
    const result = incomeFormSchema(95).safeParse({ ...income, startAge: '60' })

    expect(errorOn(result, 'endAge')).toBe('Start age must be at or before end age')
  })

  it("keeps the end age within the plan, when there's one", () => {
    expect(errorOn(incomeFormSchema(50).safeParse(income), 'endAge')).toBe('Your plan ends at 50')
    expect(incomeFormSchema(null).safeParse(income).success).toBe(true)
  })

  it('defaults new spending to your current age through the end of the plan', () => {
    expect(spendingFormValues(undefined, { current: 35, end: 95 })).toMatchObject({
      startAge: '35',
      endAge: '95',
    })
    expect(spendingFormValues(undefined, null)).toMatchObject({ startAge: '', endAge: '' })
  })

  it('turns what was typed into stored spending', () => {
    const typed = {
      name: 'Rent',
      kind: 'survival',
      yearly: '24000',
      startAge: '35',
      endAge: '95',
    } as const

    expect(spendingFormSchema(95).parse(typed)).toMatchObject({
      kind: 'survival',
      yearlyCents: 2_400_000,
    })
  })
})
