import { z } from 'zod'

import {
  experienceInputSchema,
  experiencePriorities,
  experienceRecurrences,
  experienceStatuses,
  seasonInputSchema,
  type Experience,
  type ExperienceInput,
  type Season,
} from '@/data'
import { ageField, dollarsField, parseField } from '@/lib/form-fields'
import { centsToInput } from '@/lib/money'

import type { When } from './labels'

const oneToFive = ['1', '2', '3', '4', '5'] as const
/** A rating's form value: one to five, or not rated yet. */
export const ratingOptions = ['none', ...oneToFive] as const

/**
 * Reads what was typed, then pipes into the storage schema (see
 * features/plan/form-schemas.ts for the pattern). The form holds the fields
 * of every choice of when; only the chosen one's are read and checked. A
 * one-off at an age has one age; a yearly one has a first and a last.
 */
export const experienceFormSchema = z
  .object({
    title: z.string(),
    cost: dollarsField,
    recurrence: z.enum(experienceRecurrences),
    when: z.enum(['season', 'age', 'someday']),
    seasonId: z.string(),
    startAge: z.string(),
    endAge: z.string(),
    intensity: z.enum(oneToFive),
    people: z.string(),
    priority: z.enum(experiencePriorities),
    status: z.enum(experienceStatuses),
    rating: z.enum(ratingOptions),
  })
  .transform((form, ctx): ExperienceInput => {
    let when: Pick<ExperienceInput, 'seasonId' | 'startAge' | 'endAge'> = {
      seasonId: null,
      startAge: null,
      endAge: null,
    }
    if (form.when === 'season') {
      if (form.seasonId === '') {
        ctx.addIssue({ code: 'custom', message: 'Choose a season', path: ['seasonId'] })
        return z.NEVER
      }
      when = { seasonId: form.seasonId, startAge: null, endAge: null }
    } else if (form.when === 'age') {
      const startAge = parseField(ageField, form.startAge, 'startAge', ctx)
      const endAge =
        form.recurrence === 'once' ? startAge : parseField(ageField, form.endAge, 'endAge', ctx)
      if (startAge === undefined || endAge === undefined) return z.NEVER
      when = { seasonId: null, startAge, endAge }
    }
    return {
      title: form.title,
      costCents: form.cost,
      recurrence: form.recurrence,
      ...when,
      intensity: Number(form.intensity),
      people: form.people,
      priority: form.priority,
      status: form.status,
      // A rating only counts once it's done; changing the status drops it.
      rating: form.status === 'done' && form.rating !== 'none' ? Number(form.rating) : null,
    }
  })
  .pipe(experienceInputSchema)

export type ExperienceFormValues = z.input<typeof experienceFormSchema>

/** Where a new experience starts: a season, or ages, or someday. */
export interface NewExperience {
  when: When
  seasonId?: string
  age?: number
}

export function experienceFormValues(
  experience: Experience | undefined,
  start: NewExperience = { when: 'someday' },
): ExperienceFormValues {
  if (!experience) {
    return {
      title: '',
      cost: '',
      recurrence: 'once',
      when: start.when,
      seasonId: start.seasonId ?? '',
      startAge: start.age === undefined ? '' : String(start.age),
      endAge: '',
      intensity: '2',
      people: '',
      priority: 'want',
      status: 'idea',
      rating: 'none',
    }
  }
  const when: When =
    experience.seasonId !== null ? 'season' : experience.startAge !== null ? 'age' : 'someday'
  return {
    title: experience.title,
    cost: centsToInput(experience.costCents),
    recurrence: experience.recurrence,
    when,
    seasonId: experience.seasonId ?? '',
    startAge: experience.startAge === null ? '' : String(experience.startAge),
    endAge: experience.endAge === null ? '' : String(experience.endAge),
    intensity: oneToFive[experience.intensity - 1],
    people: experience.people,
    priority: experience.priority,
    status: experience.status,
    rating: ratingOptions[experience.rating ?? 0],
  }
}

/** A season's form: its name and ages. */
export const seasonFormSchema = z
  .object({ name: z.string(), startAge: ageField, endAge: ageField })
  .pipe(seasonInputSchema)

export type SeasonFormValues = z.input<typeof seasonFormSchema>

export function seasonFormValues(season: Season | undefined): SeasonFormValues {
  if (!season) return { name: '', startAge: '', endAge: '' }
  return { name: season.name, startAge: String(season.startAge), endAge: String(season.endAge) }
}
