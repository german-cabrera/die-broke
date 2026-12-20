import { useLiveQuery } from 'dexie-react-hooks'

import { db, LOCAL_USER_ID } from './db'
import { repository } from './records'
import {
  aboutYouInputSchema,
  profileInputSchema,
  retirementInputSchema,
  type AboutYouInput,
  type Profile,
  type RetirementInput,
} from './schemas'

// Saves go through the whole-profile schema, so a change to either part is
// checked against the other: you can't retire after your plan ends.
const profiles = repository(db.profiles, profileInputSchema)

/** The current user's profile, or undefined if there isn't one yet. */
export function getProfile(): Promise<Profile | undefined> {
  return db.profiles.where('userId').equals(LOCAL_USER_ID).first()
}

/**
 * Saves About you, creating the profile if there isn't one yet: then it
 * retires at 65 (or when a shorter plan ends) with retirement spending left
 * blank, until the Retirement card says otherwise. There's only ever one
 * profile. Retirement settings are kept.
 */
export function saveProfile(input: AboutYouInput): Promise<string> {
  return db.transaction('rw', db.profiles, async () => {
    const existing = await getProfile()
    const aboutYou = aboutYouInputSchema.parse(input)
    const retirement = existing
      ? retirementInputSchema.parse(existing)
      : { retirementAge: Math.min(65, aboutYou.endAge), retirementSpendingCents: null }
    return profiles.save({ ...aboutYou, ...retirement }, existing?.id)
  })
}

/** Saves the Retirement card. Needs a profile, so About you comes first. */
export function saveRetirement(input: RetirementInput): Promise<string> {
  return db.transaction('rw', db.profiles, async () => {
    const existing = await getProfile()
    if (!existing) throw new Error('Save About you first')
    const retirement = retirementInputSchema.parse(input)
    return profiles.save({ ...aboutYouInputSchema.parse(existing), ...retirement }, existing.id)
  })
}

/** undefined while loading, null when there's no profile yet. */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => (await getProfile()) ?? null)
}
