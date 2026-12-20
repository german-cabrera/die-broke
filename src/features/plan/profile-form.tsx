import { zodResolver } from '@hookform/resolvers/zod'
import { useId } from 'react'
import { useForm } from 'react-hook-form'

import { FormButtons, FormError, TextField } from '@/components/field'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { saveProfile, type Profile, type ProfileInput } from '@/data'
import { errorMessage } from '@/lib/errors'
import { formatDollars } from '@/lib/money'

import { profileFormSchema, profileFormValues } from './form-schemas'

interface ProfileFormProps {
  profile: Profile | null
  /** What you live on in your last working year: what blank retirement spending keeps. */
  lastWorkingLivingCents: number | null
}

/** About you: the settings for the whole plan. */
export function ProfileForm({ profile, lastWorkingLivingCents }: ProfileFormProps) {
  const id = useId()
  const {
    register,
    handleSubmit,
    getValues,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting, isSubmitSuccessful },
  } = useForm({
    resolver: zodResolver(profileFormSchema),
    defaultValues: profileFormValues(profile),
  })

  async function onSubmit(values: ProfileInput) {
    try {
      await saveProfile(values)
      // What's on screen is now saved, so it becomes the new starting point
      // and the form is no longer dirty.
      reset(getValues())
    } catch (error) {
      setError('root', { message: `Couldn't save: ${errorMessage(error)}` })
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>About you</CardTitle>
        <CardDescription>The settings for your whole plan.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              id={`${id}-birthDate`}
              label="Birth date"
              type="date"
              error={errors.birthDate?.message}
              {...register('birthDate')}
            />
            <TextField
              id={`${id}-endAge`}
              label="Plan until age"
              inputMode="numeric"
              hint="Your life expectancy, or a little past it."
              error={errors.endAge?.message}
              {...register('endAge')}
            />
            <TextField
              id={`${id}-retirementAge`}
              label="Retirement age"
              inputMode="numeric"
              hint="The first year you no longer work. Income and savings set to stop when you retire end the year before."
              error={errors.retirementAge?.message}
              {...register('retirementAge')}
            />
            <TextField
              id={`${id}-retirementSpending`}
              label="Spending in retirement ($ a year)"
              inputMode="decimal"
              placeholder="Same as before retiring"
              hint={
                lastWorkingLivingCents === null
                  ? "What you'll live on once retired. Leave blank to keep living on what you do in your last working year."
                  : `What you'll live on once retired. Leave blank to keep living on what you do in your last working year: about ${formatDollars(lastWorkingLivingCents)}.`
              }
              error={errors.retirementSpending?.message}
              {...register('retirementSpending')}
            />
            <TextField
              id={`${id}-floor`}
              label="Safety cushion ($)"
              inputMode="decimal"
              hint="The least you ever want to have, for emergencies or a long life. You're warned if a year ends below it, and Spendable keeps you above it."
              error={errors.floor?.message}
              {...register('floor')}
            />
            <TextField
              id={`${id}-target`}
              label="Left at the end ($)"
              inputMode="decimal"
              hint="What you want to leave. $0 means die with zero."
              error={errors.target?.message}
              {...register('target')}
            />
            <TextField
              id={`${id}-taxRate`}
              label="Effective tax rate (%)"
              inputMode="decimal"
              placeholder="22"
              hint="Last year's total tax (federal, state and FICA) ÷ gross income. Your deductions are already in it."
              error={errors.taxRate?.message}
              {...register('taxRate')}
            />
          </div>
          <FormError message={errors.root?.message} />
          <div className="flex items-center gap-3">
            <FormButtons submitting={isSubmitting} />
            {isSubmitSuccessful && !isDirty && (
              <p className="text-sm text-muted-foreground">Saved.</p>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
