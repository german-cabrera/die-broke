import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { CheckboxField, Field, FormButtons, FormError, TextField } from '@/components/field'
import { saveIncome, type Income, type IncomeInput } from '@/data'
import { errorMessage } from '@/lib/errors'

import { incomeFormSchema, incomeFormValues, type PlanAges } from './form-schemas'

interface IncomeFormProps {
  /** The income to edit; leave out to add one. */
  income?: Income
  ages: PlanAges | null
  onDone: () => void
}

export function IncomeForm({ income, ages, onDone }: IncomeFormProps) {
  const id = useId()
  const schema = useMemo(() => incomeFormSchema(ages?.end ?? null), [ages?.end])
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: incomeFormValues(income, ages) })
  const untilRetirement = useWatch({ control, name: 'untilRetirement' })

  async function onSubmit(values: IncomeInput) {
    try {
      await saveIncome(values, income?.id)
      onDone()
    } catch (error) {
      setError('root', { message: `Couldn't save: ${errorMessage(error)}` })
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id={`${id}-name`}
          label="Name"
          placeholder="Salary"
          error={errors.name?.message}
          {...register('name')}
        />
        <TextField
          id={`${id}-yearly`}
          label="Per year, before tax ($)"
          inputMode="decimal"
          placeholder="90,000"
          hint="Gross, in today's dollars. Add 401(k) savings and any employer match under Savings."
          error={errors.yearly?.message}
          {...register('yearly')}
        />
        <TextField
          id={`${id}-startAge`}
          label="Start age"
          inputMode="numeric"
          error={errors.startAge?.message}
          {...register('startAge')}
        />
        {untilRetirement ? (
          <Field id={`${id}-endAge`} label="End age">
            <p className="py-1.5 text-sm text-muted-foreground">
              {ages ? `When you retire, at ${ages.retirement}` : 'When you retire'}
            </p>
          </Field>
        ) : (
          <TextField
            id={`${id}-endAge`}
            label="End age"
            inputMode="numeric"
            hint="Paid in the year you're this age, too."
            error={errors.endAge?.message}
            {...register('endAge')}
          />
        )}
        <div className="sm:col-span-2">
          <CheckboxField
            id={`${id}-untilRetirement`}
            label="Stops when I retire"
            {...register('untilRetirement')}
          />
        </div>
        <TextField
          id={`${id}-raise`}
          label="Yearly raise (%)"
          inputMode="decimal"
          placeholder="Keeps up with inflation"
          hint="Before inflation. Blank keeps up with inflation, like Social Security. Use 0 for a pension with no cost-of-living increase."
          error={errors.raise?.message}
          {...register('raise')}
        />
      </div>
      <FormError message={errors.root?.message} />
      <FormButtons submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
