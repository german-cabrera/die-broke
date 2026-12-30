import { useId } from 'react'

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
  type Experience,
  type Season,
} from '@/data'
import type { Plan } from '@/engine'
import { formatCents } from '@/lib/money'
import { cn } from '@/lib/utils'

import { ExperienceForm } from './experience-form'
import type { NewExperience } from './form-schema'
import { describeExperience, groupExperiences, placedAges, type ExperienceGroup } from './groups'
import { SeasonForm } from './season-form'
import { SeasonSuggestion } from './season-suggestion'

/** What's open: one form, or a delete waiting to be confirmed, at a time. */
export type Editing =
  | { kind: 'experience'; id: string }
  | { kind: 'newExperience'; group: string; start: NewExperience }
  | { kind: 'season'; id: string }
  | { kind: 'newSeason' }
  | { kind: 'deleteSeason'; id: string }
  | null

/** The list's state and what it can ask the page to do. */
interface Selection {
  editing: Editing
  setEditing: (editing: Editing) => void
  /** The experience shown on the timeline. */
  selectedId: string | null
  /** Shows an experience on the timeline. */
  onShow: (id: string) => void
}

interface ExperienceListProps extends Selection {
  plan: Plan | null
  seasons: Season[]
  experiences: Experience[]
}

/**
 * Your experiences, planned in the seasons of your life: each season with
 * what's in it, then experiences outside every season, then someday.
 * Seasons and experiences are added, edited and deleted here.
 */
export function ExperienceList({ plan, seasons, experiences, ...selection }: ExperienceListProps) {
  const { editing, setEditing } = selection
  const close = () => setEditing(null)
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
        {editing?.kind === 'newSeason' && (
          <div className="max-w-2xl">
            <SeasonForm onDone={close} />
          </div>
        )}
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
            {...selection}
          />
        ))}
        {editing?.kind === 'newExperience' && editing.group === 'anywhere' ? (
          <div className="max-w-2xl">
            <ExperienceForm start={editing.start} seasons={seasons} onDone={close} />
          </div>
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

interface GroupSectionProps extends Selection {
  group: ExperienceGroup
  seasons: Season[]
  plan: Plan | null
}

/** One season, or "Not in a season" or "Someday", with its experiences. */
function GroupSection({
  group,
  seasons,
  plan,
  editing,
  setEditing,
  selectedId,
  onShow,
}: GroupSectionProps) {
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
    // The timeline links each season here, by its id.
    <section
      id={season ? `season-${season.id}` : undefined}
      aria-labelledby={headingId}
      className="grid scroll-mt-28 gap-1"
    >
      {season && editing?.kind === 'season' && editing.id === season.id ? (
        <div className="max-w-2xl">
          <SeasonForm season={season} onDone={close} />
        </div>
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
              <li
                key={experience.id}
                id={`experience-${experience.id}`}
                className="scroll-mt-28 py-3"
              >
                <div className="max-w-2xl">
                  <ExperienceForm experience={experience} seasons={seasons} onDone={close} />
                </div>
              </li>
            ) : (
              <ExperienceRow
                key={experience.id}
                experience={experience}
                seasons={seasons}
                plan={plan}
                selected={experience.id === selectedId}
                onShow={
                  plan && placedAges(experience, seasons) ? () => onShow(experience.id) : undefined
                }
                onEdit={() => setEditing({ kind: 'experience', id: experience.id })}
              />
            ),
          )}
        </ul>
      )}
      {season && editing?.kind === 'newExperience' && editing.group === group.key && (
        <div className="max-w-2xl py-3">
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
  /** Shown on the timeline. */
  selected: boolean
  /** Shows it on the timeline; left out when it isn't on it. */
  onShow?: () => void
  onEdit: () => void
}

function ExperienceRow({
  experience,
  seasons,
  plan,
  selected,
  onShow,
  onEdit,
}: ExperienceRowProps) {
  const { when, details } = describeExperience(experience, seasons, plan)
  return (
    <li
      id={`experience-${experience.id}`}
      className={cn(
        '-mx-2 flex scroll-mt-28 items-center justify-between gap-4 rounded-md px-2 py-2',
        selected && 'bg-muted/60',
      )}
    >
      <div className="min-w-0">
        {onShow ? (
          <button
            type="button"
            className="max-w-full truncate text-left font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
            aria-label={`Show ${experience.title} on the timeline`}
            aria-pressed={selected}
            onClick={onShow}
          >
            {experience.title}
          </button>
        ) : (
          <p className="truncate font-medium">{experience.title}</p>
        )}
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
