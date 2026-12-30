import { zodResolver } from '@hookform/resolvers/zod'
import { useId, type ReactNode } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { FormButtons, FormError, TextField } from '@/components/field'
import { RadioSwitch } from '@/components/radio-switch'
import { SelectField } from '@/components/select-field'
import {
  experiencePriorities,
  experienceRecurrences,
  experienceStatuses,
  saveExperience,
  type Experience,
  type ExperienceInput,
  type Season,
} from '@/data'
import { errorMessage } from '@/lib/errors'

import {
  experienceFormSchema,
  experienceFormValues,
  ratingOptions,
  type NewExperience,
} from './form-schema'
import {
  intensityLabels,
  priorityLabels,
  recurrenceLabels,
  statusLabels,
  whenLabels,
  type When,
} from './labels'

interface ExperienceFormProps {
  /** The experience to edit; leave out to add one. */
  experience?: Experience
  /** Where a new one starts, such as the season it was added to. */
  start?: NewExperience
  seasons: Season[]
  onDone: () => void
}

const ratingLabels = { none: 'Not yet', 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' }

export function ExperienceForm({ experience, start, seasons, onDone }: ExperienceFormProps) {
  const id = useId()
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(experienceFormSchema),
    defaultValues: experienceFormValues(experience, start),
  })
  const [recurrence, when, status] = useWatch({ control, name: ['recurrence', 'when', 'status'] })
  const yearly = recurrence === 'yearly'
  // Without seasons, an experience can only go at an age or someday.
  const whens: When[] = seasons.length > 0 ? ['season', 'age', 'someday'] : ['age', 'someday']
  const seasonLabels = Object.fromEntries(
    seasons.map((s) => [s.id, `${s.name}, ${s.startAge} to ${s.endAge}`]),
  )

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
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField
            id={`${id}-title`}
            label="Experience"
            placeholder="Two weeks hiking in Patagonia"
            error={errors.title?.message}
            {...register('title')}
          />
        </div>
        <TextField
          id={`${id}-cost`}
          label={yearly ? 'Cost each year ($)' : 'Cost ($)'}
          inputMode="decimal"
          placeholder="6,000"
          hint="In today's dollars."
          error={errors.cost?.message}
          {...register('cost')}
        />
        <Choice label="How often">
          <Controller
            control={control}
            name="recurrence"
            render={({ field }) => (
              <RadioSwitch
                legend="How often"
                options={experienceRecurrences.map((value) => ({
                  value,
                  label: recurrenceLabels[value],
                }))}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </Choice>
        <div className="sm:col-span-2">
          <Choice label="When">
            <Controller
              control={control}
              name="when"
              render={({ field }) => (
                <RadioSwitch
                  legend="When"
                  options={whens.map((value) => ({ value, label: whenLabels[value] }))}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </Choice>
        </div>
        {when === 'season' && (
          <SelectField
            control={control}
            name="seasonId"
            id={`${id}-season`}
            label="Season"
            hint={
              yearly
                ? 'Counted every year of the season.'
                : "Counted in the season's middle year until you pick an age."
            }
            error={errors.seasonId?.message}
            options={seasons.map((s) => s.id)}
            labels={seasonLabels}
          />
        )}
        {when === 'age' && (
          <>
            <TextField
              id={`${id}-startAge`}
              label={yearly ? 'From age' : 'At age'}
              inputMode="numeric"
              error={errors.startAge?.message}
              {...register('startAge')}
            />
            {yearly && (
              <TextField
                id={`${id}-endAge`}
                label="Through age"
                inputMode="numeric"
                error={errors.endAge?.message}
                {...register('endAge')}
              />
            )}
          </>
        )}
        {when === 'someday' && (
          <p className="text-sm text-muted-foreground sm:col-span-2">
            Not counted in your plan until it has a season or an age.
          </p>
        )}
        <SelectField
          control={control}
          name="intensity"
          id={`${id}-intensity`}
          label="How physical"
          options={['1', '2', '3', '4', '5'] as const}
          labels={intensityLabels}
        />
        <TextField
          id={`${id}-people`}
          label="Who it's with (optional)"
          placeholder="Partner, kids, friends"
          error={errors.people?.message}
          {...register('people')}
        />
        <Choice label="Priority">
          <Controller
            control={control}
            name="priority"
            render={({ field }) => (
              <RadioSwitch
                legend="Priority"
                options={experiencePriorities.map((value) => ({
                  value,
                  label: priorityLabels[value],
                }))}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </Choice>
        <SelectField
          control={control}
          name="status"
          id={`${id}-status`}
          label="Status"
          options={experienceStatuses}
          labels={statusLabels}
        />
        {status === 'done' && (
          <Choice label="How was it?">
            <Controller
              control={control}
              name="rating"
              render={({ field }) => (
                <RadioSwitch
                  legend="How was it, from 1 to 5?"
                  options={ratingOptions.map((value) => ({ value, label: ratingLabels[value] }))}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </Choice>
        )}
      </div>
      <FormError message={errors.root?.message} />
      <FormButtons submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}

/** A visible label over a set of radio buttons, which carry their own legend. */
function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <p aria-hidden className="text-sm leading-none font-medium">
        {label}
      </p>
      {children}
    </div>
  )
}
