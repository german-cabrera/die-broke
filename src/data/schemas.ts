import { z } from 'zod'

// The single source of record types: each type below comes from its
// schema, and every write is checked against the input schema first.

const name = z.string().trim().min(1, 'Required')
const cents = z.number().int().nonnegative()
const age = z.number().int().min(0).max(120)

const ageRange = { startAge: age, endAge: age }
/** Like ageRange, but a null endAge means until you retire. */
const untilRetirementRange = { startAge: age, endAge: age.nullable() }
const agesOutOfOrder = 'Start age must be at or before end age'
const agesInOrder = {
  check: (value: { startAge: number; endAge: number | null }) =>
    value.endAge === null || value.startAge <= value.endAge,
  message: { message: agesOutOfOrder, path: ['endAge'] },
}

/** Fields the data layer adds to every record (see README, "Architecture rules"). */
const baseFields = {
  /** App-generated UUID, so records keep their id when moved to Supabase. */
  id: z.uuid(),
  /** LOCAL_USER_ID until there are user accounts. */
  userId: z.string().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}

// Seasons: stretches of life, such as your early 30s, that experiences are
// planned in (the book's time buckets). They can't overlap; that check
// needs the other seasons, so it's in seasons.ts.
const seasonFields = { name, ...ageRange }
export const seasonInputSchema = z
  .object(seasonFields)
  .refine(agesInOrder.check, agesInOrder.message)
export const seasonSchema = z
  .object({ ...baseFields, ...seasonFields })
  .refine(agesInOrder.check, agesInOrder.message)
export type SeasonInput = z.infer<typeof seasonInputSchema>
export type Season = z.infer<typeof seasonSchema>

// Experiences.
export const experienceRecurrences = ['once', 'yearly'] as const
export const experiencePriorities = ['must', 'want', 'maybe'] as const
export const experienceStatuses = ['idea', 'planned', 'booked', 'done'] as const
const oneToFive = z.number().int().min(1).max(5)
const experienceFields = {
  title: name,
  /** In today's dollars: the whole cost if once, each year's if yearly. */
  costCents: cents,
  recurrence: z.enum(experienceRecurrences),
  /**
   * When it happens is one of: a season (seasonId), ages (startAge through
   * endAge, the same age if once), or neither, for someday.
   */
  seasonId: z.string().min(1).nullable(),
  startAge: age.nullable(),
  endAge: age.nullable(),
  /** How physically demanding: 1 is easy, 5 is extreme. */
  intensity: oneToFive,
  /** Who it's with; empty when it's no one in particular. */
  people: z.string().trim().max(200),
  priority: z.enum(experiencePriorities),
  status: z.enum(experienceStatuses),
  /** How it was, from 1 to 5, once it's done. */
  rating: oneToFive.nullable(),
}
type ExperienceFields = z.infer<z.ZodObject<typeof experienceFields>>
/** The rules between an experience's fields, reported on the field to fix. */
function checkExperience(value: ExperienceFields, ctx: z.RefinementCtx) {
  const issue = (path: keyof ExperienceFields, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message })
  const { seasonId, startAge, endAge } = value
  if (seasonId !== null && (startAge !== null || endAge !== null)) {
    issue('seasonId', 'Pick a season or ages, not both')
  }
  if ((startAge === null) !== (endAge === null)) {
    issue('endAge', 'Give both ages, or neither')
  } else if (startAge !== null && endAge !== null) {
    if (value.recurrence === 'once' && startAge !== endAge) {
      issue('endAge', 'A one-off happens at one age')
    } else if (startAge > endAge) {
      issue('endAge', agesOutOfOrder)
    }
  }
  if (value.rating !== null && value.status !== 'done') {
    issue('rating', "Rate it once it's done")
  }
}
export const experienceInputSchema = z.object(experienceFields).superRefine(checkExperience)
export const experienceSchema = z
  .object({ ...baseFields, ...experienceFields })
  .superRefine(checkExperience)
export type ExperienceInput = z.infer<typeof experienceInputSchema>
export type Experience = z.infer<typeof experienceSchema>

// Profile: one per user, holding the plan-wide settings. The About you and
// Retirement cards each edit their own part of it.
const aboutYouFields = {
  /** YYYY-MM-DD. */
  birthDate: z.iso.date(),
  /** The last age to plan for. */
  endAge: age,
  /** The safety cushion: the portfolio should never end a year below this. */
  floorCents: cents,
  /** What you want left at endAge; 0 means die with zero. */
  targetEndingCents: cents,
  /** Flat effective tax rate on income, as a fraction: 0.22 means 22%. */
  taxRate: z.number().min(0).max(0.99),
  /** Yearly inflation, as a fraction: 0.03 means 3%. */
  inflationRate: z.number().min(0).max(0.2),
}
const retirementFields = {
  /**
   * The first age you're retired. Income and savings set to stop when you
   * retire end the year before.
   */
  retirementAge: age,
  /** What you live on each year once retired; null keeps what you lived on just before. */
  retirementSpendingCents: cents.nullable(),
}
const energyFields = {
  /**
   * The last age of your high-energy years: physical experiences planned
   * after it get a warning.
   */
  highEnergyEndAge: age,
}
const retiresInPlan = {
  check: (value: { retirementAge: number; endAge: number }) => value.retirementAge <= value.endAge,
  message: { message: 'Retire at or before the end of your plan', path: ['retirementAge'] },
}
export const aboutYouInputSchema = z.object(aboutYouFields)
export const retirementInputSchema = z.object(retirementFields)
/** A whole profile, checked on every save whichever part changed. */
export const profileInputSchema = z
  .object({ ...aboutYouFields, ...retirementFields, ...energyFields })
  .refine(retiresInPlan.check, retiresInPlan.message)
export const profileSchema = z
  .object({ ...baseFields, ...aboutYouFields, ...retirementFields, ...energyFields })
  .refine(retiresInPlan.check, retiresInPlan.message)
export type AboutYouInput = z.infer<typeof aboutYouInputSchema>
export type RetirementInput = z.infer<typeof retirementInputSchema>
export type ProfileInput = z.infer<typeof profileInputSchema>
export type Profile = z.infer<typeof profileSchema>

// Accounts.
export const accountTypes = ['cash', 'taxable', '401k', 'roth', 'home'] as const
const accountFields = {
  name,
  type: z.enum(accountTypes),
  balanceCents: cents,
  /** Expected yearly return before inflation, as a fraction: 0.1 means 10%. */
  expectedReturn: z.number().min(-0.5).max(0.5),
}
export const accountInputSchema = z.object(accountFields)
export const accountSchema = z.object({ ...baseFields, ...accountFields })
export type AccountInput = z.infer<typeof accountInputSchema>
export type Account = z.infer<typeof accountSchema>

// Income, before tax, every year from startAge through endAge. A null
// endAge means until you retire.
const incomeFields = {
  name,
  /** In today's dollars, for its first year. */
  yearlyCents: cents,
  ...untilRetirementRange,
  /** The yearly raise before inflation, as a fraction; null keeps up with inflation. */
  raiseRate: z.number().min(-0.5).max(0.5).nullable(),
}
export const incomeInputSchema = z
  .object(incomeFields)
  .refine(agesInOrder.check, agesInOrder.message)
export const incomeSchema = z
  .object({ ...baseFields, ...incomeFields })
  .refine(agesInOrder.check, agesInOrder.message)
export type IncomeInput = z.infer<typeof incomeInputSchema>
export type Income = z.infer<typeof incomeSchema>

// Spending, every year from startAge through endAge. Survival is what you
// need to live; lifestyle is everything above that.
export const spendingKinds = ['survival', 'lifestyle'] as const
const spendingFields = { name, kind: z.enum(spendingKinds), yearlyCents: cents, ...ageRange }
export const spendingInputSchema = z
  .object(spendingFields)
  .refine(agesInOrder.check, agesInOrder.message)
export const spendingSchema = z
  .object({ ...baseFields, ...spendingFields })
  .refine(agesInOrder.check, agesInOrder.message)
export type SpendingInput = z.infer<typeof spendingInputSchema>
export type Spending = z.infer<typeof spendingSchema>

// Contributions: money put into an account every year. Into a 401k it comes
// out of pay before tax; into any other account, out of take-home pay.
export const contributionKinds = ['percentOfIncome', 'fixed'] as const
const percentOfIncomeFields = {
  accountId: z.string().min(1),
  kind: z.literal('percentOfIncome'),
  /** Runs for as long as this income does. */
  incomeId: z.string().min(1),
  /** Your share of the income, as a fraction: 0.1 means 10%. */
  percent: z.number().min(0).max(1),
  /** What your employer adds on top, as a share of the same income. */
  employerPercent: z.number().min(0).max(1),
}
const fixedFields = {
  accountId: z.string().min(1),
  kind: z.literal('fixed'),
  yearlyCents: cents,
  /** A null endAge means until you retire. */
  ...untilRetirementRange,
}
export const contributionInputSchema = z.discriminatedUnion('kind', [
  z.object(percentOfIncomeFields),
  z.object(fixedFields).refine(agesInOrder.check, agesInOrder.message),
])
export const contributionSchema = z.discriminatedUnion('kind', [
  z.object({ ...baseFields, ...percentOfIncomeFields }),
  z.object({ ...baseFields, ...fixedFields }).refine(agesInOrder.check, agesInOrder.message),
])
export type ContributionInput = z.infer<typeof contributionInputSchema>
export type Contribution = z.infer<typeof contributionSchema>
