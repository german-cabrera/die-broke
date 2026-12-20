import { RecordList } from '@/components/record-list'
import { deleteExperience, useExperiences } from '@/data'
import { formatCents } from '@/lib/money'

import { ExperienceForm } from './experience-form'

export function ExperiencesPage() {
  const experiences = useExperiences()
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
        secondary:
          experience.targetAge === null
            ? `${formatCents(experience.costCents)}, no age yet, so not in your projection`
            : `${formatCents(experience.costCents)} at age ${experience.targetAge}`,
      })}
      renderForm={(experience, close) => <ExperienceForm experience={experience} onDone={close} />}
      onDelete={deleteExperience}
    />
  )
}
