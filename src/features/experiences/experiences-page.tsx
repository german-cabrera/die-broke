import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  deleteExperience,
  deleteSeason,
  experienceYears,
  useExperiences,
  usePlan,
  useSeasons,
  type Experience,
  type Season,
} from '@/data'
import type { Plan } from '@/engine'
import { formatCents } from '@/lib/money'

import { ExperienceForm } from './experience-form'
import type { NewExperience } from './form-schema'
import { describeExperience, groupExperiences, type ExperienceGroup } from './groups'
import { SeasonForm } from './season-form'
import { SeasonSuggestion } from './season-suggestion'

/** What's open: one form, or a delete waiting to be confirmed, at a time. */
type Editing =
  | { kind: 'experience'; id: string }
  | { kind: 'newExperience'; group: string; start: NewExperience }
  | { kind: 'season'; id: string }
  | { kind: 'newSeason' }
  | { kind: 'deleteSeason'; id: string }
  | null

/**
 * Your experiences, planned in the seasons of your life: each season with
 * what's in it, then experiences outside every season, then someday.
 */
export function ExperiencesPage() {
  const plan = usePlan()
  const seasons = useSeasons()
  const experiences = useExperiences()
  const [editing, setEditing] = useState<Editing>(null)
  const close = () => setEditing(null)

  if (seasons === undefined || experiences === undefined || plan === undefined) return null

  const groups = groupExperiences(experiences, seasons)
  const counted = experiences.reduce((sum, e) => {
    const years = experienceYears(e, seasons)
    return years ? sum + e.costCents * (years.endAge - years.startAge + 1) : sum
  }, 0)
  const current = plan
    ? seasons.find((s) => s.startAge <= plan.startAge && plan.startAge <= s.endAge)
    : undefined
  const addAnywhere: NewExperience = current
    ? { when: 'season', seasonId: current.id }
    : { when: 'someday' }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your experiences</CardTitle>
        <CardDescription>
          {experiences.length > 0
            ? `${experiences.length} ${experiences.length === 1 ? 'experience' : 'experiences'}, ${formatCents(counted)} counted in your plan, in today's dollars.`
            : 'The things you want to do, in the seasons of your life they fit.'}
        </CardDescription>
        {seasons.length > 0 && editing?.kind !== 'newSeason' && (
          <CardAction>
            <Button variant="outline" size="sm" onClick={() => setEditing({ kind: 'newSeason' })}>
              Add a season
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-6">
        {editing?.kind === 'newSeason' && <SeasonForm onDone={close} />}
        {seasons.length === 0 && editing?.kind !== 'newSeason' && (
          <SeasonSuggestion
            ages={plan && { current: plan.startAge, end: plan.endAge }}
            onAddOwn={() => setEditing({ kind: 'newSeason' })}
          />
        )}
        {groups.map((group) => (
          <GroupSection
            key={group.key}
            group={group}
            seasons={seasons}
            plan={plan}
            editing={editing}
            setEditing={setEditing}
          />
        ))}
        {editing?.kind === 'newExperience' && editing.group === 'anywhere' ? (
          <ExperienceForm start={editing.start} seasons={seasons} onDone={close} />
        ) : (
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() =>
              setEditing({ kind: 'newExperience', group: 'anywhere', start: addAnywhere })
            }
          >
            Add an experience
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

interface GroupSectionProps {
  group: ExperienceGroup
  seasons: Season[]
  plan: Plan | null
  editing: Editing
  setEditing: (editing: Editing) => void
}

/** One season, or "Not in a season" or "Someday", with its experiences. */
function GroupSection({ group, seasons, plan, editing, setEditing }: GroupSectionProps) {
  const headingId = useId()
  const close = () => setEditing(null)
  const { season } = group
  const count = group.experiences.length

  async function remove(season: Season) {
    if (count > 0 && editing?.kind !== 'deleteSeason') {
      setEditing({ kind: 'deleteSeason', id: season.id })
      return
    }
    close()
    await deleteSeason(season.id)
  }

  return (
    <section aria-labelledby={headingId} className="grid gap-1">
      {season && editing?.kind === 'season' && editing.id === season.id ? (
        <SeasonForm season={season} onDone={close} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b pb-2">
          <div className="min-w-0">
            <h3 id={headingId} className="font-medium">
              {group.title}
              {season && (
                <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                  {season.startAge} to {season.endAge}
                  {seasonTiming(season, plan)}
                </span>
              )}
            </h3>
            <p className="text-sm text-muted-foreground">
              {count === 0
                ? 'Nothing planned yet.'
                : `${count} ${count === 1 ? 'experience' : 'experiences'}` +
                  (group.costCents === null
                    ? ', not counted yet'
                    : `, ${formatCents(group.costCents)}`)}
            </p>
          </div>
          {season && (
            <div className="flex shrink-0 gap-1">
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Add an experience to ${season.name}`}
                onClick={() =>
                  setEditing({
                    kind: 'newExperience',
                    group: group.key,
                    start: { when: 'season', seasonId: season.id },
                  })
                }
              >
                Add
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Edit ${season.name}`}
                onClick={() => setEditing({ kind: 'season', id: season.id })}
              >
                Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Delete ${season.name}`}
                onClick={() => remove(season)}
              >
                Delete
              </Button>
            </div>
          )}
        </div>
      )}
      {season && editing?.kind === 'deleteSeason' && editing.id === season.id && (
        <div role="alert" className="flex flex-wrap items-center gap-2 py-2 text-sm">
          <span>
            Delete {season.name}? Its{' '}
            {count === 1 ? 'experience moves' : `${count} experiences move`} to Someday.
          </span>
          <Button variant="destructive" size="sm" onClick={() => remove(season)}>
            Delete
          </Button>
          <Button variant="ghost" size="sm" onClick={close}>
            Cancel
          </Button>
        </div>
      )}
      {count > 0 && (
        <ul className="divide-y">
          {group.experiences.map((experience) =>
            editing?.kind === 'experience' && editing.id === experience.id ? (
              <li key={experience.id} className="py-3">
                <ExperienceForm experience={experience} seasons={seasons} onDone={close} />
              </li>
            ) : (
              <ExperienceRow
                key={experience.id}
                experience={experience}
                seasons={seasons}
                plan={plan}
                onEdit={() => setEditing({ kind: 'experience', id: experience.id })}
              />
            ),
          )}
        </ul>
      )}
      {season && editing?.kind === 'newExperience' && editing.group === group.key && (
        <div className="py-3">
          <ExperienceForm start={editing.start} seasons={seasons} onDone={close} />
        </div>
      )}
    </section>
  )
}

/** ", now" for the season you're in, ", passed" for one behind you. */
function seasonTiming(season: Season, plan: Plan | null): string {
  if (!plan) return ''
  if (season.endAge < plan.startAge) return ', passed'
  if (season.startAge <= plan.startAge) return ', now'
  return ''
}

interface ExperienceRowProps {
  experience: Experience
  seasons: Season[]
  plan: Plan | null
  onEdit: () => void
}

function ExperienceRow({ experience, seasons, plan, onEdit }: ExperienceRowProps) {
  const { when, details } = describeExperience(experience, seasons, plan)
  return (
    <li className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="truncate font-medium">{experience.title}</p>
        <p className="text-sm text-muted-foreground">{when}</p>
        <p className="text-xs text-muted-foreground">{details}</p>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="sm" aria-label={`Edit ${experience.title}`} onClick={onEdit}>
          Edit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Delete ${experience.title}`}
          onClick={() => deleteExperience(experience.id)}
        >
          Delete
        </Button>
      </div>
    </li>
  )
}
