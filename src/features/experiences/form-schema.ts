import { z } from 'zod'

import { experienceInputSchema, type Experience, type ExperienceInput } from '@/data'
import { dollarsField, optionalAgeField } from '@/lib/form-fields'
import { centsToInput } from '@/lib/money'

/**
 * Reads what was typed, then pipes into the storage schema (see
 * features/plan/form-schemas.ts for the pattern). The form edits the title,
 * the cost and one age; the experience's other fields are kept, or start
 * as a light, wanted one-off: an idea, or planned once it has an age.
 */
export function experienceFormSchema(experience?: Experience) {
  return z
    .object({ title: z.string(), cost: dollarsField, targetAge: optionalAgeField })
    .transform(({ title, cost, targetAge }): ExperienceInput => ({
      intensity: experience?.intensity ?? 2,
      people: experience?.people ?? '',
      priority: experience?.priority ?? 'want',
      status: experience?.status ?? (targetAge === null ? 'idea' : 'planned'),
      rating: experience?.rating ?? null,
      title,
      costCents: cost,
      ...(targetAge === null
        ? {
            recurrence: experience?.recurrence ?? 'once',
            seasonId: experience?.seasonId ?? null,
            startAge: null,
            endAge: null,
          }
        : { recurrence: 'once', seasonId: null, startAge: targetAge, endAge: targetAge }),
    }))
    .pipe(experienceInputSchema)
}

export type ExperienceFormValues = z.input<ReturnType<typeof experienceFormSchema>>

export function experienceFormValues(experience?: Experience): ExperienceFormValues {
  if (!experience) return { title: '', cost: '', targetAge: '' }
  return {
    title: experience.title,
    cost: centsToInput(experience.costCents),
    targetAge: experience.startAge === null ? '' : String(experience.startAge),
  }
}
