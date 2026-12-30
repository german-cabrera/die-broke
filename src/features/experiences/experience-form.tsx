import { zodResolver } from '@hookform/resolvers/zod'
import { useId } from 'react'
import { useForm } from 'react-hook-form'

import { FormButtons, FormError, TextField } from '@/components/field'
import { saveExperience, type Experience, type ExperienceInput } from '@/data'
import { errorMessage } from '@/lib/errors'

import { experienceFormSchema, experienceFormValues } from './form-schema'

interface ExperienceFormProps {
  /** The experience to edit; leave out to add one. */
  experience?: Experience
  onDone: () => void
}

export function ExperienceForm({ experience, onDone }: ExperienceFormProps) {
  const id = useId()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(experienceFormSchema(experience)),
    defaultValues: experienceFormValues(experience),
  })

  async function onSubmit(values: ExperienceInput) {
    try {
      await saveExperience(values, experience?.id)
      onDone()
    } catch (error) {
      setError('root', { message: `Couldn't save: ${errorMessage(error)}` })
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <TextField
        id={`${id}-title`}
        label="Experience"
        placeholder="Two weeks in Japan"
        error={errors.title?.message}
        {...register('title')}
      />
      <div className="grid grid-cols-2 gap-4">
        <TextField
          id={`${id}-cost`}
          label="Cost ($)"
          inputMode="decimal"
          placeholder="6,000"
          error={errors.cost?.message}
          {...register('cost')}
        />
        <TextField
          id={`${id}-targetAge`}
          label="At age (optional)"
          inputMode="numeric"
          placeholder="35"
          error={errors.targetAge?.message}
          {...register('targetAge')}
        />
      </div>
      <FormError message={errors.root?.message} />
      <FormButtons submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
