import { z } from 'zod'

import {
  aboutYouInputSchema,
  accountInputSchema,
  accountTypes,
  ageOn,
  contributionInputSchema,
  contributionKinds,
  incomeInputSchema,
  retirementInputSchema,
  spendingInputSchema,
  spendingKinds,
  type Account,
  type Contribution,
  type Income,
  type Profile,
  type Spending,
} from '@/data'
import {
  ageField,
  dollarsField,
  optionalDollarsField,
  optionalPercentField,
  percentField,
} from '@/lib/form-fields'
import { centsToInput } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

// Each form schema reads what was typed, renames fields to their stored
// names, then pipes into the storage schema, so a form can't accept
// anything storage would reject. The ...FormValues functions go the other
// way, from a saved record (or nothing) to the text a form starts with.

/** Your current age, retirement age and the plan's end age, once there's a profile. */
export interface PlanAges {
  current: number
  retirement: number
  end: number
}

/** Parses one field with its schema, reporting any problem on that field. */
function parseField<T>(
  schema: z.ZodType<T, string>,
  text: string,
  path: string,
  ctx: Pick<z.core.$RefinementCtx, 'addIssue'>,
): T | undefined {
  const result = schema.safeParse(text)
  if (result.success) return result.data
  for (const issue of result.error.issues) {
    ctx.addIssue({ code: 'custom', message: issue.message, path: [path] })
  }
  return undefined
}

/** An end age, or null when it stops at retirement. undefined if it doesn't parse. */
function parseEndAge(
  form: { untilRetirement: boolean; endAge: string },
  ctx: Pick<z.core.$RefinementCtx, 'addIssue'>,
): number | null | undefined {
  return form.untilRetirement ? null : parseField(ageField, form.endAge, 'endAge', ctx)
}

// About you

/** About the long-run US average since 1926. */
export const DEFAULT_INFLATION_RATE = 0.03

/** retirementAge is the saved one, if any: the plan can't end before it. */
export function profileFormSchema(retirementAge: number | null) {
  return z
    .object({
      birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter your birth date'),
      endAge: ageField,
      floor: dollarsField,
      target: dollarsField,
      taxRate: percentField(0, 99),
      inflation: percentField(0, 20),
    })
    .transform(({ floor, target, inflation, ...rest }) => ({
      ...rest,
      floorCents: floor,
      targetEndingCents: target,
      inflationRate: inflation,
    }))
    .pipe(aboutYouInputSchema)
    .superRefine((profile, ctx) => {
      const age = ageOn(profile.birthDate, new Date())
      if (age < 0) {
        ctx.addIssue({ code: 'custom', message: "Can't be in the future", path: ['birthDate'] })
      } else if (profile.endAge <= age) {
        ctx.addIssue({ code: 'custom', message: `Must be over ${age}, your age`, path: ['endAge'] })
      } else if (retirementAge !== null && profile.endAge < retirementAge) {
        ctx.addIssue({
          code: 'custom',
          message: `Must be at or after your retirement age, ${retirementAge}`,
          path: ['endAge'],
        })
      }
    })
}

export type ProfileFormValues = z.input<ReturnType<typeof profileFormSchema>>

export function profileFormValues(profile: Profile | null): ProfileFormValues {
  if (!profile) {
    return {
      birthDate: '',
      endAge: '95',
      floor: '0',
      target: '0',
      taxRate: '',
      inflation: fractionToInput(DEFAULT_INFLATION_RATE),
    }
  }
  return {
    birthDate: profile.birthDate,
    endAge: String(profile.endAge),
    floor: centsToInput(profile.floorCents),
    target: centsToInput(profile.targetEndingCents),
    taxRate: fractionToInput(profile.taxRate),
    inflation: fractionToInput(profile.inflationRate),
  }
}

// Retirement

/** Spending is typed per month, after tax, and stored per year like every amount. */
export function retirementFormSchema(ages: Pick<PlanAges, 'current' | 'end'> | null) {
  return z
    .object({ retirementAge: ageField, monthlySpending: optionalDollarsField })
    .transform(({ retirementAge, monthlySpending }) => ({
      retirementAge,
      retirementSpendingCents: monthlySpending === null ? null : monthlySpending * 12,
    }))
    .pipe(retirementInputSchema)
    .superRefine((retirement, ctx) => {
      if (ages === null) return
      if (retirement.retirementAge > ages.end) {
        ctx.addIssue({
          code: 'custom',
          message: `Your plan ends at ${ages.end}`,
          path: ['retirementAge'],
        })
      }
      // With no working year left, there's nothing to keep living on by default.
      if (retirement.retirementAge <= ages.current && retirement.retirementSpendingCents === null) {
        ctx.addIssue({
          code: 'custom',
          message: "You're retired already: enter what you spend",
          path: ['monthlySpending'],
        })
      }
    })
}

export type RetirementFormValues = z.input<ReturnType<typeof retirementFormSchema>>

export function retirementFormValues(profile: Profile): RetirementFormValues {
  return {
    retirementAge: String(profile.retirementAge),
    // Rounded to the cent, for yearly amounts that don't split evenly.
    monthlySpending:
      profile.retirementSpendingCents === null
        ? ''
        : centsToInput(Math.round(profile.retirementSpendingCents / 12)),
  }
}

// Accounts

/**
 * What a new account's return starts at, before inflation, until you type
 * your own. Invested accounts: about the S&P 500's long-run average since
 * 1926. Cash: checking pays close to nothing. A home isn't counted, so its
 * return is only for reference: about inflation.
 */
export const defaultReturns: Record<Account['type'], number> = {
  cash: 0,
  taxable: 0.1,
  '401k': 0.1,
  roth: 0.1,
  home: 0.03,
}

/**
 * The return a new account shows after its type changes from one to the
 * other: the new type's default while it still shows the old one's, so a
 * return you typed is never replaced.
 */
export function returnForType(shown: string, from: Account['type'], to: Account['type']): string {
  return shown === fractionToInput(defaultReturns[from])
    ? fractionToInput(defaultReturns[to])
    : shown
}

export const accountFormSchema = z
  .object({
    name: z.string(),
    type: z.enum(accountTypes),
    balance: dollarsField,
    expectedReturn: percentField(-50, 50),
  })
  .transform(({ balance, ...rest }) => ({ ...rest, balanceCents: balance }))
  .pipe(accountInputSchema)

export type AccountFormValues = z.input<typeof accountFormSchema>

export function accountFormValues(account?: Account): AccountFormValues {
  if (!account) {
    return {
      name: '',
      type: '401k',
      balance: '',
      expectedReturn: fractionToInput(defaultReturns['401k']),
    }
  }
  return {
    name: account.name,
    type: account.type,
    balance: centsToInput(account.balanceCents),
    expectedReturn: fractionToInput(account.expectedReturn),
  }
}

// Income and spending: a yearly amount over a range of ages.

/** A check that the end age is within the plan, when there's one and an end age. */
function endsInPlan(planEndAge: number | null) {
  return {
    check: (value: { endAge: number | null }) =>
      planEndAge === null || value.endAge === null || value.endAge <= planEndAge,
    params: { message: `Your plan ends at ${planEndAge}`, path: ['endAge'] },
  }
}

export function incomeFormSchema(planEndAge: number | null) {
  const inPlan = endsInPlan(planEndAge)
  return (
    z
      .object({
        name: z.string(),
        yearly: z.string(),
        startAge: z.string(),
        untilRetirement: z.boolean(),
        endAge: z.string(),
        raise: z.string(),
      })
      // Every field is checked here, in one pass, so all problems show at once.
      .transform((form, ctx): z.input<typeof incomeInputSchema> => {
        const yearlyCents = parseField(dollarsField, form.yearly, 'yearly', ctx)
        const startAge = parseField(ageField, form.startAge, 'startAge', ctx)
        const endAge = parseEndAge(form, ctx)
        const raiseRate = parseField(optionalPercentField(-50, 50), form.raise, 'raise', ctx)
        if (
          yearlyCents === undefined ||
          startAge === undefined ||
          endAge === undefined ||
          raiseRate === undefined
        ) {
          return z.NEVER
        }
        return { name: form.name, yearlyCents, startAge, endAge, raiseRate }
      })
      .pipe(incomeInputSchema)
      .refine(inPlan.check, inPlan.params)
  )
}

export type IncomeFormValues = z.input<ReturnType<typeof incomeFormSchema>>

/** A new income starts this year and stops when you retire, like a salary. */
export function incomeFormValues(
  income: Income | undefined,
  ages: PlanAges | null,
): IncomeFormValues {
  if (!income) {
    return {
      name: '',
      yearly: '',
      startAge: ages ? String(ages.current) : '',
      untilRetirement: true,
      endAge: '',
      raise: '',
    }
  }
  return {
    name: income.name,
    yearly: centsToInput(income.yearlyCents),
    startAge: String(income.startAge),
    untilRetirement: income.endAge === null,
    endAge: income.endAge === null ? '' : String(income.endAge),
    raise: income.raiseRate === null ? '' : fractionToInput(income.raiseRate),
  }
}

export function spendingFormSchema(planEndAge: number | null) {
  const inPlan = endsInPlan(planEndAge)
  return z
    .object({
      name: z.string(),
      kind: z.enum(spendingKinds),
      yearly: dollarsField,
      startAge: ageField,
      endAge: ageField,
    })
    .transform(({ yearly, ...rest }) => ({ ...rest, yearlyCents: yearly }))
    .pipe(spendingInputSchema)
    .refine(inPlan.check, inPlan.params)
}

export type SpendingFormValues = z.input<ReturnType<typeof spendingFormSchema>>

export function spendingFormValues(
  spending: Spending | undefined,
  ages: PlanAges | null,
): SpendingFormValues {
  if (!spending) {
    return {
      name: '',
      kind: 'survival',
      yearly: '',
      startAge: ages ? String(ages.current) : '',
      endAge: ages ? String(ages.end) : '',
    }
  }
  return {
    name: spending.name,
    kind: spending.kind,
    yearly: centsToInput(spending.yearlyCents),
    startAge: String(spending.startAge),
    endAge: String(spending.endAge),
  }
}

// Savings (contributions). The form holds the fields of both kinds, and only
// the chosen kind's fields are read and checked.

const shareField = percentField(0, 100)

export function contributionFormSchema(planEndAge: number | null) {
  const inPlan = endsInPlan(planEndAge)
  return (
    z
      .object({
        accountId: z.string(),
        kind: z.enum(contributionKinds),
        incomeId: z.string(),
        percent: z.string(),
        employerPercent: z.string(),
        monthly: z.string(),
        startAge: z.string(),
        untilRetirement: z.boolean(),
        endAge: z.string(),
      })
      // Every field is checked here, in one pass, so all problems show at once.
      .transform((form, ctx): z.input<typeof contributionInputSchema> => {
        const { accountId } = form
        if (accountId === '') {
          ctx.addIssue({ code: 'custom', message: 'Choose an account', path: ['accountId'] })
        }
        if (form.kind === 'percentOfIncome') {
          if (form.incomeId === '') {
            ctx.addIssue({ code: 'custom', message: 'Choose an income', path: ['incomeId'] })
          }
          const percent = parseField(shareField, form.percent, 'percent', ctx)
          const employerPercent =
            form.employerPercent.trim() === ''
              ? 0
              : parseField(shareField, form.employerPercent, 'employerPercent', ctx)
          if (
            accountId === '' ||
            form.incomeId === '' ||
            percent === undefined ||
            employerPercent === undefined
          ) {
            return z.NEVER
          }
          return {
            accountId,
            kind: 'percentOfIncome',
            incomeId: form.incomeId,
            percent,
            employerPercent,
          }
        }
        // A fixed amount is entered per month, the way it leaves a paycheck,
        // and stored per year like every other amount.
        const monthlyCents = parseField(dollarsField, form.monthly, 'monthly', ctx)
        const startAge = parseField(ageField, form.startAge, 'startAge', ctx)
        const endAge = parseEndAge(form, ctx)
        if (
          accountId === '' ||
          monthlyCents === undefined ||
          startAge === undefined ||
          endAge === undefined
        ) {
          return z.NEVER
        }
        return { accountId, kind: 'fixed', yearlyCents: monthlyCents * 12, startAge, endAge }
      })
      .pipe(contributionInputSchema)
      .refine((c) => c.kind !== 'fixed' || inPlan.check(c), inPlan.params)
  )
}

export type ContributionFormValues = z.input<ReturnType<typeof contributionFormSchema>>

interface ContributionDefaults {
  /** Accounts savings can go into: every account but the home. */
  accounts: Account[]
  incomes: Income[]
  ages: PlanAges | null
}

/**
 * A new contribution starts as a share of your first income into your
 * first 401k (or first account), or a fixed amount if there's no income.
 */
export function contributionFormValues(
  contribution: Contribution | undefined,
  { accounts, incomes, ages }: ContributionDefaults,
): ContributionFormValues {
  const blank = {
    incomeId: incomes[0]?.id ?? '',
    percent: '',
    employerPercent: '',
    monthly: '',
    startAge: ages ? String(ages.current) : '',
    untilRetirement: true,
    endAge: '',
  }
  if (!contribution) {
    const into = accounts.find((a) => a.type === '401k') ?? accounts[0]
    return {
      ...blank,
      accountId: into?.id ?? '',
      kind: incomes.length > 0 ? 'percentOfIncome' : 'fixed',
    }
  }
  if (contribution.kind === 'fixed') {
    return {
      ...blank,
      accountId: contribution.accountId,
      kind: 'fixed',
      // Rounded to the cent, for yearly amounts that don't split evenly.
      monthly: centsToInput(Math.round(contribution.yearlyCents / 12)),
      startAge: String(contribution.startAge),
      untilRetirement: contribution.endAge === null,
      endAge: contribution.endAge === null ? '' : String(contribution.endAge),
    }
  }
  return {
    ...blank,
    accountId: contribution.accountId,
    kind: 'percentOfIncome',
    incomeId: contribution.incomeId,
    percent: fractionToInput(contribution.percent),
    employerPercent:
      contribution.employerPercent === 0 ? '' : fractionToInput(contribution.employerPercent),
  }
}
