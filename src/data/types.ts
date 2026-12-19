import type { Cents } from '@/lib/money'

/** Fields every stored record has (see README, "Architecture rules"). */
export interface BaseRecord {
  /** App-generated UUID, so records keep their id when moved to Supabase. */
  id: string
  /** LOCAL_USER_ID until there are user accounts. */
  userId: string
  /** ISO 8601 timestamps. */
  createdAt: string
  updatedAt: string
}

/**
 * A thing you want to do. The README's other experience fields (bucket,
 * recurrence, intensity, people, priority, status, rating) arrive with
 * milestone 4. Dexie only declares indexed fields, so adding unindexed
 * ones needs no schema change.
 */
export interface Experience extends BaseRecord {
  title: string
  costCents: Cents
  /** The age you'd like to do it at, if you've picked one. */
  targetAge: number | null
}

/** What a caller provides; the data layer fills in the BaseRecord fields. */
export type ExperienceInput = Pick<Experience, 'title' | 'costCents' | 'targetAge'>
