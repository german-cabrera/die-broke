import { RecordList } from '@/components/record-list'
import { deleteExperience, useExperiences, useSeasons, type Experience, type Season } from '@/data'
import { formatCents } from '@/lib/money'

import { ExperienceForm } from './experience-form'

export function ExperiencesPage() {
  const experiences = useExperiences()
  const seasons = useSeasons()
  const totalCents = experiences?.reduce((sum, e) => sum + e.costCents, 0) ?? 0

  return (
    <RecordList
      title="Your experiences"
      description={
        experiences?.length
          ? `${experiences.length} planned, ${formatCents(totalCents)} in total.`
          : 'Things you want to do, and roughly what they cost.'
      }
      items={experiences}
      emptyText="Nothing yet. Add the first one."
      addLabel="Add an experience"
      describe={(experience) => ({
        primary: experience.title,
        secondary: describeWhen(experience, seasons ?? []),
      })}
      renderForm={(experience, close) => <ExperienceForm experience={experience} onDone={close} />}
      onDelete={deleteExperience}
    />
  )
}

/** Its cost and when it happens, in a few words. */
function describeWhen(experience: Experience, seasons: Season[]): string {
  const cost = formatCents(experience.costCents)
  const each = experience.recurrence === 'yearly' ? `${cost} a year` : cost
  const season = seasons.find((s) => s.id === experience.seasonId)
  const when = season
    ? `${each} in ${season.name}`
    : experience.startAge === null || experience.endAge === null
      ? `${each}, someday, so not in your projection`
      : experience.startAge === experience.endAge
        ? `${each} at age ${experience.startAge}`
        : `${each}, ages ${experience.startAge} to ${experience.endAge}`
  return experience.status === 'done' ? `${when}, done` : when
}
