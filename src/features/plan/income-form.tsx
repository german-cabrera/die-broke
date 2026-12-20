import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo } from 'react'
import { useForm } from 'react-hook-form'

import { FormButtons, FormError, TextField } from '@/components/field'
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
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: incomeFormValues(income, ages) })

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
          hint="Gross. Add 401(k) savings and any employer match under Savings."
          error={errors.yearly?.message}
          {...register('yearly')}
        />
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
          hint="Retiring is just your salary ending."
          error={errors.endAge?.message}
          {...register('endAge')}
        />
      </div>
      <FormError message={errors.root?.message} />
      <FormButtons submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
