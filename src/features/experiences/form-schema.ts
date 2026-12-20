import { z } from 'zod'

import { experienceInputSchema, type Experience } from '@/data'
import { dollarsField, optionalAgeField } from '@/lib/form-fields'
import { centsToInput } from '@/lib/money'

// Reads what was typed, then pipes into the storage schema (see
// features/plan/form-schemas.ts for the pattern).
export const experienceFormSchema = z
  .object({ title: z.string(), cost: dollarsField, targetAge: optionalAgeField })
  .transform(({ cost, ...rest }) => ({ ...rest, costCents: cost }))
  .pipe(experienceInputSchema)

export type ExperienceFormValues = z.input<typeof experienceFormSchema>

export function experienceFormValues(experience?: Experience): ExperienceFormValues {
  if (!experience) return { title: '', cost: '', targetAge: '' }
  return {
    title: experience.title,
    cost: centsToInput(experience.costCents),
    targetAge: experience.targetAge === null ? '' : String(experience.targetAge),
  }
}
