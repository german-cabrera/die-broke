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

/** Where a new profile's high-energy years end, until you change it. */
const HIGH_ENERGY_END_AGE = 60

/**
 * Saves About you, creating the profile if there isn't one yet: then it
 * retires at 65 (or when a shorter plan ends) with retirement spending left
 * blank, until the Retirement card says otherwise, and its high-energy
 * years end at 60. There's only ever one profile. Everything else in it is
 * kept.
 */
export function saveProfile(input: AboutYouInput): Promise<string> {
  return db.transaction('rw', db.profiles, async () => {
    const existing = await getProfile()
    const aboutYou = aboutYouInputSchema.parse(input)
    const rest = existing
      ? { ...retirementInputSchema.parse(existing), highEnergyEndAge: existing.highEnergyEndAge }
      : {
          retirementAge: Math.min(65, aboutYou.endAge),
          retirementSpendingCents: null,
          highEnergyEndAge: HIGH_ENERGY_END_AGE,
        }
    return profiles.save({ ...aboutYou, ...rest }, existing?.id)
  })
}

/** Saves the Retirement card. Needs a profile, so About you comes first. */
export function saveRetirement(input: RetirementInput): Promise<string> {
  return db.transaction('rw', db.profiles, async () => {
    const existing = await getProfile()
    if (!existing) throw new Error('Save About you first')
    const retirement = retirementInputSchema.parse(input)
    return profiles.save(
      {
        ...aboutYouInputSchema.parse(existing),
        ...retirement,
        highEnergyEndAge: existing.highEnergyEndAge,
      },
      existing.id,
    )
  })
}

/** undefined while loading, null when there's no profile yet. */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => (await getProfile()) ?? null)
}
