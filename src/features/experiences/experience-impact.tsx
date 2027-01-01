import {
  BriefcaseIcon,
  MousePointerClickIcon,
  PencilIcon,
  SunsetIcon,
  TargetIcon,
  TrendingUpIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { Experience, Season } from '@/data'
import { inflationFactor, type Plan } from '@/engine'
import { formatCentsCompact } from '@/lib/money'

import { ExperienceBadges } from './experience-badges'
import { describeExperience } from './groups'
import { workText, type LifeImpact } from './impact'

interface ExperienceImpactProps {
  /** The picked experience, or null for none. */
  experience: Experience | null
  seasons: Season[]
  plan: Plan
  impact: LifeImpact | null
  thisYear: number
  onEdit: (id: string) => void
  onClose: () => void
}

/**
 * What the experience picked on the timeline does to your retirement: how
 * much less you'd retire with, for what comes before it, and how much more
 * you'd need, for what comes after; and how much work it takes. Balances
 * are in their own year's dollars, like the plan's numbers, with today's
 * beside them; the price is in today's.
 */
export function ExperienceImpact({
  experience,
  seasons,
  plan,
  impact,
  thisYear,
  onEdit,
  onClose,
}: ExperienceImpactProps) {
  if (!experience) {
    return (
      <p className="flex items-center gap-3 rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
        <MousePointerClickIcon className="size-4 shrink-0 text-experience" aria-hidden />
        Pick an experience on the timeline, or its name in the list, to see what it does to your
        retirement.
      </p>
    )
  }
  const { when } = describeExperience(experience, seasons, plan)
  // Measured when you retire, or now if you're retired already.
  const at = Math.max(plan.retirementAge, plan.startAge)
  const retireYear = thisYear + at - plan.startAge
  const today = (cents: number) => formatCentsCompact(cents / inflationFactor(at, plan))
  const stats = impact
    ? [impact.retireCents, impact.numberCents, impact.weeksOfWork].filter((v) => v !== null)
    : []

  return (
    <div
      className="grid animate-in gap-4 rounded-xl border border-experience/25 bg-experience/[0.04] p-4 duration-300 fade-in-0 slide-in-from-bottom-1 sm:p-5"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-experience/15 text-experience">
            <SunsetIcon className="size-4.5" aria-hidden />
          </span>
          <div className="grid min-w-0 gap-1">
            <h3 className="font-heading text-base leading-tight font-semibold tracking-tight">
              {experience.title}
            </h3>
            <p className="text-sm text-muted-foreground">{when}</p>
            <ExperienceBadges experience={experience} className="mt-0.5" />
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="outline" size="sm" onClick={() => onEdit(experience.id)}>
            <PencilIcon data-icon="inline-start" />
            Edit
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose}>
            <XIcon />
          </Button>
        </div>
      </div>
      {impact && stats.length > 0 ? (
        <>
          <dl className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
            {impact.retireCents !== null && (
              <Stat
                icon={TrendingUpIcon}
                label={`When you retire at ${plan.retirementAge}`}
                value={`${formatCentsCompact(impact.retireCents)} less`}
                detail={`Off what you're on pace for, in ${retireYear} dollars · ${today(impact.retireCents)} in today's`}
              />
            )}
            {impact.numberCents !== null && (
              <Stat
                icon={TargetIcon}
                label="Your number"
                value={
                  Math.abs(impact.numberCents) < 100
                    ? 'No change'
                    : `${formatCentsCompact(impact.numberCents)} ${impact.numberCents > 0 ? 'more' : 'less'}`
                }
                detail={`What you'd need at ${at} to afford it too · ${today(Math.abs(impact.numberCents))} in today's`}
              />
            )}
            {impact.weeksOfWork !== null && (
              <Stat
                icon={BriefcaseIcon}
                label="Work it takes"
                value={workText(impact.weeksOfWork)}
                detail="Of your take-home pay today"
              />
            )}
          </dl>
          {impact.timesPrice !== null && impact.timesPrice >= 1.1 && (
            <p className="text-sm text-pretty text-muted-foreground">
              By {plan.retirementAge} it costs you about{' '}
              <span className="font-semibold text-experience">
                {Math.round(impact.timesPrice * 10) / 10}×
              </span>{' '}
              its price in today's dollars, because that money would have kept growing until then.
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {experience.status === 'done'
            ? "Done, so it's paid for and not counted in your plan."
            : impact
              ? "Your plan ends before you retire, so there's no retirement to measure it by."
              : 'Not counted in your plan yet: give it a season or an age.'}
        </p>
      )}
    </div>
  )
}

function Stat({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: LucideIcon
  label: string
  value: string
  detail: string
}) {
  return (
    <div className="grid content-start gap-1 rounded-lg border border-border bg-card/70 px-3.5 py-3">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        {label}
      </dt>
      <dd className="text-xl font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className="text-xs text-pretty text-muted-foreground">{detail}</dd>
    </div>
  )
}
