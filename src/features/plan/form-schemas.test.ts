import { describe, expect, it } from 'vitest'

import {
  accountFormSchema,
  accountFormValues,
  contributionFormSchema,
  contributionFormValues,
  incomeFormSchema,
  incomeFormValues,
  profileFormSchema,
  profileFormValues,
  returnForType,
  retirementFormSchema,
  retirementFormValues,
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

describe('about you form', () => {
  const typed = {
    birthDate: '1991-06-15',
    endAge: '95',
    floor: '50,000',
    target: '0',
    taxRate: '22.5',
    inflation: '3',
  }
  const schema = profileFormSchema(null)

  it('turns what was typed into the About you part of the profile', () => {
    expect(schema.parse(typed)).toEqual({
      birthDate: '1991-06-15',
      endAge: 95,
      floorCents: 5_000_000,
      targetEndingCents: 0,
      taxRate: 0.225,
      inflationRate: 0.03,
    })
  })

  it('requires a birth date in the past', () => {
    expect(errorOn(schema.safeParse({ ...typed, birthDate: '' }), 'birthDate')).toBe(
      'Enter your birth date',
    )
    expect(errorOn(schema.safeParse({ ...typed, birthDate: '2999-01-01' }), 'birthDate')).toBe(
      "Can't be in the future",
    )
  })

  it('requires the plan to end after your current age', () => {
    expect(errorOn(schema.safeParse({ ...typed, endAge: '20' }), 'endAge')).toMatch(
      /^Must be over \d+, your age$/,
    )
  })

  it('keeps inflation from 0 to 20%', () => {
    expect(errorOn(schema.safeParse({ ...typed, inflation: '25' }), 'inflation')).toBe(
      'Enter a percent from 0 to 20',
    )
    expect(errorOn(schema.safeParse({ ...typed, inflation: '' }), 'inflation')).toBe(
      'Enter a percent from 0 to 20',
    )
  })

  it('keeps the end of the plan at or after your saved retirement age', () => {
    const retiringAt70 = profileFormSchema(70)

    expect(errorOn(retiringAt70.safeParse({ ...typed, endAge: '68' }), 'endAge')).toBe(
      'Must be at or after your retirement age, 70',
    )
    expect(retiringAt70.safeParse({ ...typed, endAge: '70' }).success).toBe(true)
  })

  it('starts empty, or from the saved profile', () => {
    expect(profileFormValues(null)).toEqual({
      birthDate: '',
      endAge: '95',
      floor: '0',
      target: '0',
      taxRate: '',
      inflation: '3',
    })
    const saved = {
      ...schema.parse(typed),
      retirementAge: 60,
      retirementSpendingCents: null,
      highEnergyEndAge: 60,
    }
    expect(profileFormValues({ ...stamps, ...saved })).toEqual({ ...typed, floor: '50000' })
  })
})

describe('retirement form', () => {
  const ages = { current: 35, end: 95 }

  it('stores spending typed per month as a yearly amount, or null when blank', () => {
    expect(
      retirementFormSchema(ages).parse({ retirementAge: '60', monthlySpending: '5,000' }),
    ).toEqual({ retirementAge: 60, retirementSpendingCents: 6_000_000 })
    expect(retirementFormSchema(ages).parse({ retirementAge: '60', monthlySpending: '' })).toEqual({
      retirementAge: 60,
      retirementSpendingCents: null,
    })
  })

  it('keeps retirement within the plan', () => {
    const result = retirementFormSchema(ages).safeParse({
      retirementAge: '96',
      monthlySpending: '',
    })

    expect(errorOn(result, 'retirementAge')).toBe('Your plan ends at 95')
  })

  it('asks what you spend when you are retired already', () => {
    const retired = { retirementAge: '35', monthlySpending: '' }

    expect(errorOn(retirementFormSchema(ages).safeParse(retired), 'monthlySpending')).toBe(
      "You're retired already: enter what you spend",
    )
    expect(
      retirementFormSchema(ages).safeParse({ ...retired, monthlySpending: '4000' }).success,
    ).toBe(true)
  })

  it('starts from the saved profile, rounding uneven yearly amounts to the cent', () => {
    const profile = {
      ...stamps,
      id: 'p',
      birthDate: '1991-06-15',
      endAge: 95,
      floorCents: 0,
      targetEndingCents: 0,
      taxRate: 0.22,
      inflationRate: 0.03,
      retirementAge: 60,
      retirementSpendingCents: 6_000_000,
      highEnergyEndAge: 60,
    }

    expect(retirementFormValues(profile)).toEqual({ retirementAge: '60', monthlySpending: '5000' })
    expect(
      retirementFormValues({ ...profile, retirementSpendingCents: null }).monthlySpending,
    ).toBe('')
    expect(
      retirementFormValues({ ...profile, retirementSpendingCents: 100_000 }).monthlySpending,
    ).toBe('83.33')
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

  it("starts a new 401(k) at the S&P 500's long-run 10%", () => {
    expect(accountFormValues()).toMatchObject({ type: '401k', expectedReturn: '10' })
  })

  it("moves a new account to its type's default return, unless you typed your own", () => {
    expect(returnForType('10', '401k', 'cash')).toBe('0')
    expect(returnForType('0', 'cash', 'roth')).toBe('10')
    expect(returnForType('7', '401k', 'cash')).toBe('7')
    expect(returnForType('', 'cash', 'taxable')).toBe('')
  })
})

describe('income and spending forms', () => {
  const income = {
    name: 'Salary',
    yearly: '90,000',
    startAge: '35',
    untilRetirement: false,
    endAge: '55',
    raise: '',
  }

  it('turns what was typed into a stored income', () => {
    expect(incomeFormSchema(95).parse(income)).toEqual({
      name: 'Salary',
      yearlyCents: 9_000_000,
      startAge: 35,
      endAge: 55,
      raiseRate: null,
    })
  })

  it('stores a raise, or null when blank to keep up with inflation', () => {
    expect(incomeFormSchema(95).parse({ ...income, raise: '4.5' })).toMatchObject({
      raiseRate: 0.045,
    })
    expect(incomeFormSchema(95).parse({ ...income, raise: '0' })).toMatchObject({ raiseRate: 0 })
    expect(incomeFormSchema(95).parse({ ...income, raise: ' ' })).toMatchObject({
      raiseRate: null,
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

  it('stops at retirement when ticked, ignoring the end age box', () => {
    const typed = { ...income, untilRetirement: true, endAge: 'not read' }

    expect(incomeFormSchema(95).parse(typed)).toMatchObject({ endAge: null })
  })

  it('reports every bad field at once', () => {
    const result = incomeFormSchema(95).safeParse({
      ...income,
      yearly: 'lots',
      startAge: 'soon',
      endAge: '200',
      raise: '60',
    })

    expect(errorOn(result, 'yearly')).toBe('Enter an amount like 4500 or 1,250.50')
    expect(errorOn(result, 'startAge')).toBe('Enter a whole age from 0 to 120')
    expect(errorOn(result, 'endAge')).toBe('Enter a whole age from 0 to 120')
    expect(errorOn(result, 'raise')).toBe('Enter a percent from -50 to 50')
  })

  it('starts new income this year, stopping at retirement, and round-trips saved income', () => {
    expect(incomeFormValues(undefined, { current: 35, retirement: 60, end: 95 })).toEqual({
      name: '',
      yearly: '',
      startAge: '35',
      untilRetirement: true,
      endAge: '',
      raise: '',
    })
    const salary = { ...stamps, id: 'i', name: 'Salary', yearlyCents: 9_000_000, startAge: 35 }
    for (const [endAge, raiseRate] of [
      [null, null],
      [55, 0.045],
    ] as const) {
      const saved = { ...salary, endAge, raiseRate }
      expect(incomeFormSchema(95).parse(incomeFormValues(saved, null))).toEqual({
        name: 'Salary',
        yearlyCents: 9_000_000,
        startAge: 35,
        endAge,
        raiseRate,
      })
    }
  })

  it('defaults new spending to your current age through the end of the plan', () => {
    expect(spendingFormValues(undefined, { current: 35, retirement: 60, end: 95 })).toMatchObject({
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

describe('savings form', () => {
  const blank = {
    accountId: 'k401',
    incomeId: '',
    percent: '',
    employerPercent: '',
    monthly: '',
    startAge: '',
    untilRetirement: false,
    endAge: '',
  }

  it('turns a share of an income into a stored contribution', () => {
    const typed = {
      ...blank,
      kind: 'percentOfIncome',
      incomeId: 'salary',
      percent: '10',
      employerPercent: '4',
    } as const

    expect(contributionFormSchema(95).parse(typed)).toEqual({
      accountId: 'k401',
      kind: 'percentOfIncome',
      incomeId: 'salary',
      percent: 0.1,
      employerPercent: 0.04,
    })
  })

  it('treats a blank employer share as none', () => {
    const typed = { ...blank, kind: 'percentOfIncome', incomeId: 'salary', percent: '6' } as const

    expect(contributionFormSchema(95).parse(typed)).toMatchObject({ employerPercent: 0 })
  })

  it('turns a monthly amount into a stored yearly contribution, ignoring the other fields', () => {
    const typed = {
      ...blank,
      kind: 'fixed',
      percent: 'not read',
      monthly: '500',
      startAge: '35',
      endAge: '50',
    } as const

    expect(contributionFormSchema(95).parse(typed)).toEqual({
      accountId: 'k401',
      kind: 'fixed',
      yearlyCents: 600_000,
      startAge: 35,
      endAge: 50,
    })
  })

  it('reports problems on the fields of the chosen kind', () => {
    const share = contributionFormSchema(95).safeParse({
      ...blank,
      accountId: '',
      kind: 'percentOfIncome',
      percent: '150',
    })
    expect(errorOn(share, 'accountId')).toBe('Choose an account')
    expect(errorOn(share, 'incomeId')).toBe('Choose an income')
    expect(errorOn(share, 'percent')).toBe('Enter a percent from 0 to 100')

    const fixedAmount = contributionFormSchema(95).safeParse({
      ...blank,
      kind: 'fixed',
      monthly: 'lots',
      startAge: '35',
      endAge: '50',
    })
    expect(errorOn(fixedAmount, 'monthly')).toBe('Enter an amount like 4500 or 1,250.50')
  })

  it('stops a fixed amount at retirement when ticked', () => {
    const typed = {
      ...blank,
      kind: 'fixed',
      monthly: '500',
      startAge: '35',
      untilRetirement: true,
    } as const

    expect(contributionFormSchema(95).parse(typed)).toMatchObject({ kind: 'fixed', endAge: null })
  })

  it('keeps a fixed amount within the plan', () => {
    const typed = { ...blank, kind: 'fixed', monthly: '100', startAge: '35', endAge: '99' } as const

    expect(errorOn(contributionFormSchema(95).safeParse(typed), 'endAge')).toBe(
      'Your plan ends at 95',
    )
  })

  const stampsFor = (id: string) => ({ ...stamps, id })
  const k401 = {
    ...stampsFor('k401'),
    name: '401k',
    type: '401k',
    balanceCents: 0,
    expectedReturn: 0.05,
  } as const
  const roth = {
    ...stampsFor('roth'),
    name: 'Roth',
    type: 'roth',
    balanceCents: 0,
    expectedReturn: 0.05,
  } as const
  const salary = {
    ...stampsFor('salary'),
    name: 'Salary',
    yearlyCents: 9_000_000,
    startAge: 35,
    endAge: 55,
    raiseRate: null,
  }

  it('starts new savings as a share of your first income into your 401k', () => {
    expect(
      contributionFormValues(undefined, {
        accounts: [roth, k401],
        incomes: [salary],
        ages: { current: 35, retirement: 60, end: 95 },
      }),
    ).toMatchObject({ accountId: 'k401', kind: 'percentOfIncome', incomeId: 'salary' })
  })

  it('starts as a fixed amount when there is no income', () => {
    expect(
      contributionFormValues(undefined, { accounts: [roth], incomes: [], ages: null }),
    ).toMatchObject({ accountId: 'roth', kind: 'fixed', incomeId: '' })
  })

  it('shows a yearly amount that does not split evenly to the nearest cent a month', () => {
    const uneven = {
      ...stampsFor('c3'),
      accountId: 'k401',
      kind: 'fixed',
      yearlyCents: 650_050,
      startAge: 35,
      endAge: 50,
    } as const

    expect(
      contributionFormValues(uneven, { accounts: [k401], incomes: [], ages: null }),
    ).toMatchObject({
      monthly: '541.71',
    })
  })

  it('round-trips saved savings of both kinds', () => {
    const context = { accounts: [k401], incomes: [salary], ages: null }
    const share = {
      ...stampsFor('c1'),
      accountId: 'k401',
      kind: 'percentOfIncome',
      incomeId: 'salary',
      percent: 0.1,
      employerPercent: 0,
    } as const
    const fixedAmount = {
      ...stampsFor('c2'),
      accountId: 'k401',
      kind: 'fixed',
      yearlyCents: 600_000,
      startAge: 35,
      endAge: 50,
    } as const

    expect(contributionFormSchema(95).parse(contributionFormValues(share, context))).toEqual({
      accountId: 'k401',
      kind: 'percentOfIncome',
      incomeId: 'salary',
      percent: 0.1,
      employerPercent: 0,
    })
    expect(contributionFormSchema(95).parse(contributionFormValues(fixedAmount, context))).toEqual({
      accountId: 'k401',
      kind: 'fixed',
      yearlyCents: 600_000,
      startAge: 35,
      endAge: 50,
    })
    const untilRetirement = { ...fixedAmount, endAge: null }
    expect(
      contributionFormSchema(95).parse(contributionFormValues(untilRetirement, context)),
    ).toMatchObject({ kind: 'fixed', endAge: null })
  })
})
