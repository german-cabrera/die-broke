import { z } from 'zod'

import { parseDollars } from './money'
import { parsePercent } from './percent'

// Form fields hold what the user typed. These schemas turn that text into
// the values we store, with messages written for a person, not a developer.

/** A dollar amount, stored as cents. */
export const dollarsField = z.string().transform((text, ctx) => {
  const cents = parseDollars(text)
  if (cents === null) {
    ctx.addIssue({ code: 'custom', message: 'Enter an amount like 4500 or 1,250.50' })
    return z.NEVER
  }
  return cents
})

/** Like dollarsField, but blank means no amount (null). */
export const optionalDollarsField = z.string().transform((text, ctx) => {
  if (text.trim() === '') return null
  const cents = parseDollars(text)
  if (cents === null) {
    ctx.addIssue({ code: 'custom', message: 'Enter an amount like 4500 or 1,250.50' })
    return z.NEVER
  }
  return cents
})

/** A percent between min and max, stored as a fraction: "5" becomes 0.05. */
export function percentField(min: number, max: number) {
  return z.string().transform((text, ctx) => {
    const fraction = parsePercent(text)
    if (fraction === null || fraction < min / 100 || fraction > max / 100) {
      ctx.addIssue({ code: 'custom', message: `Enter a percent from ${min} to ${max}` })
      return z.NEVER
    }
    return fraction
  })
}

/** Like percentField, but blank means no percent (null). */
export function optionalPercentField(min: number, max: number) {
  const percent = percentField(min, max)
  return z.string().transform((text, ctx) => {
    if (text.trim() === '') return null
    const result = percent.safeParse(text)
    if (!result.success) {
      for (const issue of result.error.issues)
        ctx.addIssue({ code: 'custom', message: issue.message })
      return z.NEVER
    }
    return result.data
  })
}

function parseAge(text: string): number | null {
  const cleaned = text.trim()
  if (!/^\d{1,3}$/.test(cleaned)) return null
  const age = Number(cleaned)
  return age <= 120 ? age : null
}

const ageMessage = 'Enter a whole age from 0 to 120'

/** A whole age from 0 to 120. */
export const ageField = z.string().transform((text, ctx) => {
  const age = parseAge(text)
  if (age === null) {
    ctx.addIssue({ code: 'custom', message: ageMessage })
    return z.NEVER
  }
  return age
})

/** Like ageField, but blank means no age yet (null). */
export const optionalAgeField = z.string().transform((text, ctx) => {
  if (text.trim() === '') return null
  const age = parseAge(text)
  if (age === null) {
    ctx.addIssue({ code: 'custom', message: ageMessage })
    return z.NEVER
  }
  return age
})

/**
 * Parses one field with its schema, reporting any problem on that field.
 * For forms that check fields only some of the time, such as those of the
 * option chosen.
 */
export function parseField<T>(
  schema: z.ZodType<T, string>,
  text: string,
  path: string,
  ctx: Pick<z.core.$RefinementCtx, 'addIssue'>,
): T | undefined {
  const result = schema.safeParse(text)
  if (result.success) return result.data
  for (const issue of result.error.issues) {
    ctx.addIssue({ code: 'custom', message: issue.message, path: [path] })
  }
  return undefined
}
