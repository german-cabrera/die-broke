import { experienceYears, type Experience, type PaidYears, type Season } from '@/data'
import { toFutureCents, type Plan } from '@/engine'
import { formatCents } from '@/lib/money'

import { priorityLabels, statusLabels } from './labels'

/** Where an experience is placed, done or not: the ages it's paid in if counted. */
export function placedAges(experience: Experience, seasons: Season[]): PaidYears | null {
  return experienceYears({ ...experience, status: 'planned' }, seasons)
}

export interface ExperienceGroup {
  /** The season's id, or 'other' or 'someday'. */
  key: string
  /** null for experiences at ages outside every season, and for someday. */
  season: Season | null
  title: string
  experiences: Experience[]
  /** What they cost in all, in today's dollars, yearly ones every year; null for someday. */
  costCents: number | null
}

/**
 * Experiences by season, youngest first, with every season shown even
 * when it's empty. One placed at ages goes in the season its first age is
 * in; ages outside every season go in "Not in a season", and the rest in
 * "Someday", each shown only when it has experiences. Within a group they
 * run in age order, then by title.
 */
export function groupExperiences(experiences: Experience[], seasons: Season[]): ExperienceGroup[] {
  const sorted = [...seasons].sort((a, b) => a.startAge - b.startAge)
  const keyOf = (experience: Experience) => {
    if (experience.seasonId !== null) {
      return sorted.some((s) => s.id === experience.seasonId) ? experience.seasonId : 'someday'
    }
    const age = experience.startAge
    if (age === null) return 'someday'
    return sorted.find((s) => s.startAge <= age && age <= s.endAge)?.id ?? 'other'
  }
  const byKey = new Map<string, Experience[]>()
  for (const experience of experiences) {
    const key = keyOf(experience)
    byKey.set(key, [...(byKey.get(key) ?? []), experience])
  }
  const inOrder = (items: Experience[]) =>
    items.sort(
      (a, b) =>
        (placedAges(a, seasons)?.startAge ?? Infinity) -
          (placedAges(b, seasons)?.startAge ?? Infinity) || a.title.localeCompare(b.title),
    )
  const total = (items: Experience[]) =>
    items.reduce((sum, e) => {
      const ages = placedAges(e, seasons)
      return sum + e.costCents * (ages ? ages.endAge - ages.startAge + 1 : 1)
    }, 0)

  const groups: ExperienceGroup[] = sorted.map((season) => {
    const items = inOrder(byKey.get(season.id) ?? [])
    return {
      key: season.id,
      season,
      title: season.name,
      experiences: items,
      costCents: total(items),
    }
  })
  const other = byKey.get('other')
  if (other) {
    const items = inOrder(other)
    groups.push({
      key: 'other',
      season: null,
      title: 'Not in a season',
      experiences: items,
      costCents: total(items),
    })
  }
  const someday = byKey.get('someday')
  if (someday) {
    groups.push({
      key: 'someday',
      season: null,
      title: 'Someday',
      experiences: [...someday].sort((a, b) => a.title.localeCompare(b.title)),
      costCents: null,
    })
  }
  return groups
}

/** How physically demanding, in a word. */
/** How physical an experience is, by intensity from 1 to 5, in a word. */
export const intensityNames = ['Easy', 'Light', 'Moderate', 'Hard', 'Extreme']

/**
 * An experience in two lines: what it costs and when, then the rest. With a
 * plan, a future one-off also says about what it will cost then, at the
 * plan's inflation.
 */
export function describeExperience(
  experience: Experience,
  seasons: Season[],
  plan: Pick<Plan, 'startAge' | 'inflationRate'> | null,
): { when: string; details: string } {
  const cost = formatCents(experience.costCents)
  const yearly = experience.recurrence === 'yearly'
  const season = seasons.find((s) => s.id === experience.seasonId)
  const ages = placedAges(experience, seasons)
  let when: string
  if (season && ages) {
    when = yearly
      ? `${cost} a year, every year of ${season.name}`
      : `${cost} in ${season.name}, counted at ${ages.startAge}`
  } else if (ages) {
    when = yearly
      ? `${cost} a year, ages ${ages.startAge} to ${ages.endAge}`
      : `${cost} at ${ages.startAge}`
  } else {
    when = `${yearly ? `${cost} a year` : cost}, someday`
  }
  if (plan && ages && !yearly && ages.startAge > plan.startAge && experience.status !== 'done') {
    // To the dollar: a guess decades out has no use for cents.
    const thenCents =
      Math.round(toFutureCents(experience.costCents, ages.startAge, plan) / 100) * 100
    when += ` (about ${formatCents(thenCents)} then)`
  }

  const status =
    experience.status === 'done' && experience.rating !== null
      ? `Done, rated ${experience.rating} of 5`
      : statusLabels[experience.status]
  const details = [
    intensityNames[experience.intensity - 1],
    experience.people && `with ${experience.people}`,
    priorityLabels[experience.priority],
    status,
  ]
    .filter(Boolean)
    .join(' · ')
  return { when, details }
}
