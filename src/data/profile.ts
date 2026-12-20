import { useLiveQuery } from 'dexie-react-hooks'

import { db, LOCAL_USER_ID } from './db'
import { repository } from './records'
import { profileInputSchema, type Profile, type ProfileInput } from './schemas'

const profiles = repository(db.profiles, profileInputSchema)

/** The current user's profile, or undefined if there isn't one yet. */
export function getProfile(): Promise<Profile | undefined> {
  return db.profiles.where('userId').equals(LOCAL_USER_ID).first()
}

/** Creates the profile, or updates it if it exists. There's only ever one. */
export function saveProfile(input: ProfileInput): Promise<string> {
  return db.transaction('rw', db.profiles, async () => {
    const existing = await getProfile()
    return profiles.save(input, existing?.id)
  })
}

/**
 * Chooses where leftover take-home pay goes; null goes back to the default
 * (the first cash account, then the first brokerage account). Needs a profile.
 */
export function setLeftoverAccount(accountId: string | null): Promise<void> {
  return db.transaction('rw', [db.profiles, db.accounts], async () => {
    const profile = await getProfile()
    if (!profile) throw new Error('Save About you first')
    if (accountId !== null && !(await db.accounts.get(accountId))) {
      throw new Error(`No account with id ${accountId}`)
    }
    await db.profiles.update(profile.id, {
      leftoverAccountId: accountId ?? undefined,
      updatedAt: new Date().toISOString(),
    })
  })
}

/** undefined while loading, null when there's no profile yet. */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => (await getProfile()) ?? null)
}
