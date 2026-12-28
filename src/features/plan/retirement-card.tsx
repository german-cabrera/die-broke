import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { FormButtons, FormError, TextField } from '@/components/field'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { saveRetirement, type Profile, type RetirementInput } from '@/data'
import { toFutureCents } from '@/engine'
import { errorMessage } from '@/lib/errors'
import { formatCentsCompact, formatDollars, parseDollars } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { retirementFormSchema, retirementFormValues, type PlanAges } from './form-schemas'

interface RetirementCardProps {
  /** null until About you is saved. */
  profile: Profile | null
  ages: PlanAges | null
  /** What you live on this year, while working: for comparison. */
  livingNowCents: number | null
  /** What you live on in your last working year: what blank spending keeps. */
  lastWorkingLivingCents: number | null
  /** Your projected total when you retire, if that's after this year. */
  atRetirementCents: number | null
  /** Incomes and savings that stop when you retire. */
  stops: string[]
  /**
   * When given, amounts also show in the dollars of the year you retire:
   * spending as you type it, and what you'd have saved.
   */
  future?: { inflationRate: number; startAge: number; thisYear: number }
}

const perMonth = (yearlyCents: number) => formatDollars(Math.round(yearlyCents / 12))

/** When you'll retire, and what you'll spend then. */
export function RetirementCard({ profile, ...facts }: RetirementCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Retirement</CardTitle>
        <CardDescription>When you'll stop working, and what you'll spend then.</CardDescription>
      </CardHeader>
      <CardContent>
        {profile === null ? (
          <p className="text-sm text-muted-foreground">
            Save About you first, then set when you'll retire.
          </p>
        ) : (
          <RetirementForm profile={profile} {...facts} />
        )}
      </CardContent>
    </Card>
  )
}

function RetirementForm({
  profile,
  ages,
  livingNowCents,
  lastWorkingLivingCents,
  atRetirementCents,
  stops,
  future,
}: RetirementCardProps & { profile: Profile }) {
  const id = useId()
  // Built from the two ages, not the ages object, which is new on every render.
  const current = ages?.current ?? null
  const end = ages?.end ?? null
  const schema = useMemo(
    () => retirementFormSchema(current === null || end === null ? null : { current, end }),
    [current, end],
  )
  const {
    control,
    register,
    handleSubmit,
    getValues,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting, isSubmitSuccessful },
  } = useForm({ resolver: zodResolver(schema), defaultValues: retirementFormValues(profile) })
  const typed = useWatch({ control })

  async function onSubmit(values: RetirementInput) {
    try {
      await saveRetirement(values)
      reset(getValues())
    } catch (error) {
      setError('root', { message: `Couldn't save: ${errorMessage(error)}` })
    }
  }

  // Spending is entered in today's dollars; what it will take then, as typed.
  const typedAge = Number(typed.retirementAge)
  const retireAge =
    future && Number.isInteger(typedAge) && typedAge >= future.startAge
      ? typedAge
      : profile.retirementAge
  const typedMonthly = parseDollars(typed.monthlySpending ?? '')
  const monthlyCents =
    typedMonthly ??
    (lastWorkingLivingCents === null ? null : Math.round(lastWorkingLivingCents / 12))
  const inYear = (age: number) => (future ? future.thisYear + age - future.startAge : 0)
  const thenFact =
    future &&
    monthlyCents !== null &&
    monthlyCents > 0 &&
    retireAge > future.startAge &&
    `In today's dollars. At ${fractionToInput(future.inflationRate)}% inflation, ${formatDollars(monthlyCents)} a month today is about ${formatDollars(toFutureCents(monthlyCents, retireAge, future))} a month in ${inYear(retireAge)}, your first year retired.`

  const facts = [
    thenFact,
    livingNowCents !== null && `You live on about ${perMonth(livingNowCents)} a month now.`,
    stops.length > 0 &&
      `When you retire at ${profile.retirementAge}, these stop: ${stops.join(', ')}.`,
    atRetirementCents !== null &&
      (future
        ? `You'd have about ${formatCentsCompact(toFutureCents(atRetirementCents, profile.retirementAge, future))} saved by then, in ${inYear(profile.retirementAge)} dollars.`
        : `You'd have about ${formatCentsCompact(atRetirementCents)} saved by then.`),
  ].filter((fact) => typeof fact === 'string')

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id={`${id}-retirementAge`}
          label="Retirement age"
          inputMode="numeric"
          hint="The first year you no longer work. Income and savings set to stop when you retire end the year before."
          error={errors.retirementAge?.message}
          {...register('retirementAge')}
        />
        <TextField
          id={`${id}-monthlySpending`}
          label="Spending in retirement ($ a month)"
          inputMode="decimal"
          placeholder={
            lastWorkingLivingCents === null
              ? 'Same as before retiring'
              : `Same as before: ${perMonth(lastWorkingLivingCents)}`
          }
          hint="After tax: what you'll actually spend. The app adds the tax on 401(k) withdrawals. Leave blank to keep what you live on just before retiring."
          error={errors.monthlySpending?.message}
          {...register('monthlySpending')}
        />
      </div>
      {facts.length > 0 && (
        <ul className="grid gap-1 text-sm text-muted-foreground">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      )}
      <FormError message={errors.root?.message} />
      <div className="flex items-center gap-3">
        <FormButtons submitting={isSubmitting} />
        {isSubmitSuccessful && !isDirty && <p className="text-sm text-muted-foreground">Saved.</p>}
      </div>
    </form>
  )
}
