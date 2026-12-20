import { z } from 'zod'

import {
  accountInputSchema,
  accountTypes,
  ageOn,
  incomeInputSchema,
  profileInputSchema,
  spendingInputSchema,
  spendingKinds,
  type Account,
  type Income,
  type Profile,
  type Spending,
} from '@/data'
import { ageField, dollarsField, percentField } from '@/lib/form-fields'
import { centsToInput } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

// Each form schema reads what was typed, renames fields to their stored
// names, then pipes into the storage schema, so a form can't accept
// anything storage would reject. The ...FormValues functions go the other
// way, from a saved record (or nothing) to the text a form starts with.

/** Your current age and the plan's end age, once there's a profile. */
export interface PlanAges {
  current: number
  end: number
}

// Profile

export const profileFormSchema = z
  .object({
    birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter your birth date'),
    endAge: ageField,
    floor: dollarsField,
    target: dollarsField,
    taxRate: percentField(0, 99),
  })
  .transform(({ floor, target, ...rest }) => ({
    ...rest,
    floorCents: floor,
    targetEndingCents: target,
  }))
  .pipe(profileInputSchema)
  .superRefine((profile, ctx) => {
    const age = ageOn(profile.birthDate, new Date())
    if (age < 0) {
      ctx.addIssue({ code: 'custom', message: "Can't be in the future", path: ['birthDate'] })
    } else if (profile.endAge <= age) {
      ctx.addIssue({ code: 'custom', message: `Must be over ${age}, your age`, path: ['endAge'] })
    }
  })

export type ProfileFormValues = z.input<typeof profileFormSchema>

export function profileFormValues(profile: Profile | null): ProfileFormValues {
  if (!profile) return { birthDate: '', endAge: '95', floor: '0', target: '0', taxRate: '' }
  return {
    birthDate: profile.birthDate,
    endAge: String(profile.endAge),
    floor: centsToInput(profile.floorCents),
    target: centsToInput(profile.targetEndingCents),
    taxRate: fractionToInput(profile.taxRate),
  }
}

// Accounts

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
  if (!account) return { name: '', type: 'taxable', balance: '', expectedReturn: '' }
  return {
    name: account.name,
    type: account.type,
    balance: centsToInput(account.balanceCents),
    expectedReturn: fractionToInput(account.expectedReturn),
  }
}

// Income and spending: a yearly amount over a range of ages.

/** A check that the end age is within the plan, when there's one. */
function endsInPlan(planEndAge: number | null) {
  return {
    check: (value: { endAge: number }) => planEndAge === null || value.endAge <= planEndAge,
    params: { message: `Your plan ends at ${planEndAge}`, path: ['endAge'] },
  }
}

export function incomeFormSchema(planEndAge: number | null) {
  const inPlan = endsInPlan(planEndAge)
  return z
    .object({ name: z.string(), yearly: dollarsField, startAge: ageField, endAge: ageField })
    .transform(({ yearly, ...rest }) => ({ ...rest, yearlyCents: yearly }))
    .pipe(incomeInputSchema)
    .refine(inPlan.check, inPlan.params)
}

export type IncomeFormValues = z.input<ReturnType<typeof incomeFormSchema>>

export function incomeFormValues(
  income: Income | undefined,
  ages: PlanAges | null,
): IncomeFormValues {
  if (!income) {
    return { name: '', yearly: '', startAge: ages ? String(ages.current) : '', endAge: '' }
  }
  return {
    name: income.name,
    yearly: centsToInput(income.yearlyCents),
    startAge: String(income.startAge),
    endAge: String(income.endAge),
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
