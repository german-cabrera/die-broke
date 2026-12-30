import { zodResolver } from '@hookform/resolvers/zod'
import { useId } from 'react'
import { useForm } from 'react-hook-form'

import { FormButtons, FormError, TextField } from '@/components/field'
import { saveSeason, type Season, type SeasonInput } from '@/data'
import { errorMessage } from '@/lib/errors'

import { seasonFormSchema, seasonFormValues } from './form-schema'

interface SeasonFormProps {
  /** The season to edit; leave out to add one. */
  season?: Season
  onDone: () => void
}

export function SeasonForm({ season, onDone }: SeasonFormProps) {
  const id = useId()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(seasonFormSchema), defaultValues: seasonFormValues(season) })

  async function onSubmit(values: SeasonInput) {
    try {
      await saveSeason(values, season?.id)
      onDone()
    } catch (error) {
      setError('root', { message: `Couldn't save: ${errorMessage(error)}` })
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <TextField
          id={`${id}-name`}
          label="Season"
          placeholder="Early 30s"
          error={errors.name?.message}
          {...register('name')}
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
          error={errors.endAge?.message}
          {...register('endAge')}
        />
      </div>
      <FormError message={errors.root?.message} />
      <FormButtons submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
