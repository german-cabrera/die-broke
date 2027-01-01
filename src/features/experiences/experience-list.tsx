import { CompassIcon, HourglassIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useId } from 'react'

import { SectionHeading } from '@/components/section-heading'
import { Button } from '@/components/ui/button'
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

import { ExperienceBadges } from './experience-badges'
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
    <section aria-labelledby="experiences-heading" className="grid gap-6 surface p-5 sm:p-6">
      <SectionHeading
        id="experiences-heading"
        icon={CompassIcon}
        title="Your experiences"
        description={
          experiences.length > 0 ? (
            <>
              {experiences.length} {experiences.length === 1 ? 'experience' : 'experiences'},{' '}
              <span className="font-medium text-foreground">{formatCents(counted)}</span> counted in
              your plan, in today's dollars.
            </>
          ) : (
            'The things you want to do, in the seasons of your life they fit.'
          )
        }
        actions={
          seasons.length > 0 &&
          editing?.kind !== 'newSeason' && (
            <Button variant="outline" size="sm" onClick={() => setEditing({ kind: 'newSeason' })}>
              <PlusIcon data-icon="inline-start" />
              Add a season
            </Button>
          )
        }
      />
      <div className="grid gap-6">
        {editing?.kind === 'newSeason' && (
          <div className={formPanel}>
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
          <div className={formPanel}>
            <ExperienceForm start={editing.start} seasons={seasons} onDone={close} />
          </div>
        ) : (
          <Button
            variant="outline"
            size="lg"
            className="h-11 w-full border-dashed text-muted-foreground hover:border-experience/50 hover:text-foreground"
            onClick={() =>
              setEditing({ kind: 'newExperience', group: 'anywhere', start: addAnywhere })
            }
          >
            <PlusIcon data-icon="inline-start" />
            Add an experience
          </Button>
        )}
      </div>
    </section>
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
    // The timeline links each group here: a season by its id, or "other".
    <section
      id={`group-${group.key}`}
      aria-labelledby={headingId}
      className="grid scroll-mt-28 gap-1"
    >
      {season && editing?.kind === 'season' && editing.id === season.id ? (
        <div className={formPanel}>
          <SeasonForm season={season} onDone={close} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border pb-2.5">
          <div className="min-w-0">
            <h3 id={headingId} className="flex flex-wrap items-center gap-2 font-semibold">
              {group.title}
              {season && (
                <span className="text-sm font-normal text-muted-foreground tabular-nums">
                  {season.startAge} to {season.endAge}
                </span>
              )}
              {season && seasonTiming(season, plan) === 'now' && (
                <span className="rounded-full bg-brand/15 px-2 py-px text-[0.7rem] font-medium text-brand">
                  Now
                </span>
              )}
              {season && seasonTiming(season, plan) === 'passed' && (
                <span className="rounded-full bg-foreground/[0.07] px-2 py-px text-[0.7rem] font-medium text-muted-foreground">
                  Passed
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
            <div className="flex shrink-0 gap-0.5 text-muted-foreground">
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
                <PlusIcon data-icon="inline-start" />
                Add
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                title="Edit season"
                aria-label={`Edit ${season.name}`}
                onClick={() => setEditing({ kind: 'season', id: season.id })}
              >
                <PencilIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                title="Delete season"
                aria-label={`Delete ${season.name}`}
                className="hover:text-destructive"
                onClick={() => remove(season)}
              >
                <Trash2Icon />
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
        <ul className="-mx-2 grid gap-1 pt-1">
          {group.experiences.map((experience) =>
            editing?.kind === 'experience' && editing.id === experience.id ? (
              <li
                key={experience.id}
                id={`experience-${experience.id}`}
                className="scroll-mt-28 px-2 py-1"
              >
                <div className={formPanel}>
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
        <div className={cn(formPanel, 'mt-1')}>
          <ExperienceForm start={editing.start} seasons={seasons} onDone={close} />
        </div>
      )}
    </section>
  )
}

/** Where a form opens in the list: a panel of its own. */
const formPanel =
  'max-w-2xl animate-in rounded-xl border border-border bg-foreground/[0.025] p-4 duration-200 fade-in-0 sm:p-5'

/** 'now' for the season you're in, 'passed' for one behind you. */
function seasonTiming(season: Season, plan: Plan | null): 'now' | 'passed' | null {
  if (!plan) return null
  if (season.endAge < plan.startAge) return 'passed'
  if (season.startAge <= plan.startAge) return 'now'
  return null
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
  const { when } = describeExperience(experience, seasons, plan)
  const ages = placedAges(experience, seasons)
  return (
    <li
      id={`experience-${experience.id}`}
      className={cn(
        'group flex scroll-mt-28 items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-foreground/[0.03]',
        selected && 'bg-experience/[0.07] ring-1 ring-experience/40 hover:bg-experience/[0.09]',
        experience.status === 'done' && 'opacity-75',
      )}
    >
      {/* When, at a glance: the age, or a range for every year of one. */}
      <span
        className={cn(
          'grid h-11 w-14 shrink-0 place-content-center justify-items-center rounded-lg text-center leading-none',
          !ages
            ? 'bg-foreground/[0.05] text-muted-foreground'
            : experience.status === 'done'
              ? 'bg-positive/12 text-positive'
              : 'bg-experience/12 text-experience',
        )}
        aria-hidden
      >
        {ages ? (
          <>
            <span className="text-[0.6rem] font-medium tracking-wide uppercase opacity-80">
              {ages.startAge === ages.endAge ? 'Age' : 'Ages'}
            </span>
            <span className="mt-0.5 text-sm font-semibold tabular-nums">
              {ages.startAge === ages.endAge
                ? ages.startAge
                : `${ages.startAge}–${String(ages.endAge).slice(-2)}`}
            </span>
          </>
        ) : (
          <HourglassIcon className="size-4.5" />
        )}
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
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
        <p className="truncate text-sm text-muted-foreground">{when}</p>
        <ExperienceBadges experience={experience} />
      </div>
      <div className="flex shrink-0 gap-0.5 text-muted-foreground transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        <Button
          variant="ghost"
          size="icon-sm"
          title="Edit"
          aria-label={`Edit ${experience.title}`}
          onClick={onEdit}
        >
          <PencilIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Delete"
          aria-label={`Delete ${experience.title}`}
          className="hover:text-destructive"
          onClick={() => deleteExperience(experience.id)}
        >
          <Trash2Icon />
        </Button>
      </div>
    </li>
  )
}
