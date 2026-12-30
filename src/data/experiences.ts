import { useLiveQuery } from 'dexie-react-hooks'

import { db } from './db'
import { repository } from './records'
import {
  experienceInputSchema,
  type Experience,
  type ExperienceInput,
  type Season,
} from './schemas'

const experiences = repository(db.experiences, experienceInputSchema)

export const listExperiences = experiences.list
export const deleteExperience = experiences.remove

/**
 * Creates an experience, or updates it when an id is given. Returns its id.
 * Its season, if it has one, must exist.
 */
export function saveExperience(input: ExperienceInput, id?: string): Promise<string> {
  return db.transaction('rw', [db.experiences, db.seasons], async () => {
    if (input.seasonId !== null && !(await db.seasons.get(input.seasonId))) {
      throw new Error('That season no longer exists')
    }
    return experiences.save(input, id)
  })
}

/** All experiences, oldest first; undefined while loading. Re-renders on change. */
export function useExperiences(): Experience[] | undefined {
  return useLiveQuery(listExperiences)
}

/** The ages an experience is paid in, through endAge. */
export interface PaidYears {
  startAge: number
  endAge: number
}

/**
 * When an experience is paid for, or null when it isn't counted: it's for
 * someday, or done, and so already paid. A one-off in a season counts in
 * the season's middle year (the earlier one, when there are two middle
 * years); a yearly one counts every year of the season. The projection and
 * the chart both place experiences with this, so they always agree.
 */
export function experienceYears(
  experience: Pick<Experience, 'recurrence' | 'seasonId' | 'startAge' | 'endAge' | 'status'>,
  seasons: Pick<Season, 'id' | 'startAge' | 'endAge'>[],
): PaidYears | null {
  if (experience.status === 'done') return null
  if (experience.seasonId !== null) {
    const season = seasons.find((s) => s.id === experience.seasonId)
    if (!season) return null
    if (experience.recurrence === 'yearly') {
      return { startAge: season.startAge, endAge: season.endAge }
    }
    const middle = Math.floor((season.startAge + season.endAge) / 2)
    return { startAge: middle, endAge: middle }
  }
  if (experience.startAge === null || experience.endAge === null) return null
  return { startAge: experience.startAge, endAge: experience.endAge }
}
