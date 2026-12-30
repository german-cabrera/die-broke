import { XIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { Experience, Season } from '@/data'
import { inflationFactor, type Plan } from '@/engine'
import { formatCentsCompact } from '@/lib/money'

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
 * What the experience picked on the timeline costs you over your life: how
 * much less you'd have left at the end and when you retire, and how much
 * work it takes. Balances are in their own year's dollars, like the plan's
 * numbers; the price is in today's.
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
      <p className="border-t pt-4 text-sm text-muted-foreground">
        Pick an experience on the timeline, or its name in the list, to see what it costs you over
        your life.
      </p>
    )
  }
  const { when, details } = describeExperience(experience, seasons, plan)
  const endYear = thisYear + plan.endAge - plan.startAge
  // The ending balance a year-end belongs to the next age.
  const endingToday = impact ? impact.endingCents / inflationFactor(plan.endAge + 1, plan) : 0
  const times = impact && impact.paidCents > 0 ? endingToday / impact.paidCents : 0

  return (
    <div className="grid gap-3 border-t pt-4" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-medium">{experience.title}</h3>
          <p className="text-sm text-muted-foreground">{when}</p>
          <p className="text-xs text-muted-foreground">{details}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="outline" size="sm" onClick={() => onEdit(experience.id)}>
            Edit
          </Button>
          <Button variant="ghost" size="sm" aria-label="Close" onClick={onClose}>
            <XIcon />
          </Button>
        </div>
      </div>
      {impact ? (
        <>
          <dl className="grid gap-2 sm:grid-cols-3">
            <Stat
              label={`Left at ${plan.endAge}`}
              value={`${formatCentsCompact(impact.endingCents)} less`}
              detail={`In ${endYear} dollars · ${formatCentsCompact(endingToday)} in today's`}
            />
            {impact.retireCents !== null && (
              <Stat
                label={`When you retire at ${plan.retirementAge}`}
                value={
                  impact.retireCents > 0
                    ? `${formatCentsCompact(impact.retireCents)} less`
                    : 'No change'
                }
                detail={
                  impact.retireCents > 0
                    ? "Off what you're on pace for"
                    : 'It comes after you retire'
                }
              />
            )}
            {impact.weeksOfWork !== null && (
              <Stat
                label="Work it takes"
                value={workText(impact.weeksOfWork)}
                detail="Of your take-home pay today"
              />
            )}
          </dl>
          {times >= 1.1 && (
            <p className="text-sm text-muted-foreground">
              By {plan.endAge} it costs you about {Math.round(times * 10) / 10} times its price in
              today's dollars, because that money would have kept growing.
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {experience.status === 'done'
            ? "Done, so it's paid for and not counted in your plan."
            : 'Not counted in your plan yet: give it a season or an age.'}
        </p>
      )}
    </div>
  )
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="grid content-start gap-0.5 rounded-lg border px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className="text-xs text-muted-foreground">{detail}</dd>
    </div>
  )
}
