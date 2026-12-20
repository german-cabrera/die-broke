import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo } from 'react'
import { useForm } from 'react-hook-form'

import { FormButtons, FormError, TextField } from '@/components/field'
import { SelectField } from '@/components/select-field'
import { saveSpending, spendingKinds, type Spending, type SpendingInput } from '@/data'
import { errorMessage } from '@/lib/errors'

import { spendingFormSchema, spendingFormValues, type PlanAges } from './form-schemas'
import { spendingKindLabels } from './labels'

interface SpendingFormProps {
  /** The spending to edit; leave out to add some. */
  spending?: Spending
  ages: PlanAges | null
  onDone: () => void
}

export function SpendingForm({ spending, ages, onDone }: SpendingFormProps) {
  const id = useId()
  const schema = useMemo(() => spendingFormSchema(ages?.end ?? null), [ages?.end])
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: spendingFormValues(spending, ages) })

  async function onSubmit(values: SpendingInput) {
    try {
      await saveSpending(values, spending?.id)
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
          placeholder="Rent and bills"
          error={errors.name?.message}
          {...register('name')}
        />
        <SelectField
          control={control}
          name="kind"
          id={`${id}-kind`}
          label="Kind"
          hint="Survival is what you need to live; lifestyle is the rest."
          options={spendingKinds}
          labels={spendingKindLabels}
        />
        <TextField
          id={`${id}-yearly`}
          label="Per year ($)"
          inputMode="decimal"
          placeholder="40,000"
          hint="In today's dollars. Count paycheck deductions like health insurance here."
          error={errors.yearly?.message}
          {...register('yearly')}
        />
        <div className="grid grid-cols-2 gap-4">
          <TextField
            id={`${id}-startAge`}
            label="From age"
            inputMode="numeric"
            error={errors.startAge?.message}
            {...register('startAge')}
          />
          <TextField
            id={`${id}-endAge`}
            label="Through age"
            inputMode="numeric"
            error={errors.endAge?.message}
            {...register('endAge')}
          />
        </div>
      </div>
      <FormError message={errors.root?.message} />
      <FormButtons submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
