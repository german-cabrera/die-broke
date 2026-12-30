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
      <p className="border-t pt-4 text-sm text-muted-foreground">
        Pick an experience on the timeline, or its name in the list, to see what it does to your
        retirement.
      </p>
    )
  }
  const { when, details } = describeExperience(experience, seasons, plan)
  // Measured when you retire, or now if you're retired already.
  const at = Math.max(plan.retirementAge, plan.startAge)
  const retireYear = thisYear + at - plan.startAge
  const today = (cents: number) => formatCentsCompact(cents / inflationFactor(at, plan))
  const stats = impact
    ? [impact.retireCents, impact.numberCents, impact.weeksOfWork].filter((v) => v !== null)
    : []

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
      {impact && stats.length > 0 ? (
        <>
          <dl className="grid gap-2 sm:grid-cols-3">
            {impact.retireCents !== null && (
              <Stat
                label={`When you retire at ${plan.retirementAge}`}
                value={`${formatCentsCompact(impact.retireCents)} less`}
                detail={`Off what you're on pace for, in ${retireYear} dollars · ${today(impact.retireCents)} in today's`}
              />
            )}
            {impact.numberCents !== null && (
              <Stat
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
                label="Work it takes"
                value={workText(impact.weeksOfWork)}
                detail="Of your take-home pay today"
              />
            )}
          </dl>
          {impact.timesPrice !== null && impact.timesPrice >= 1.1 && (
            <p className="text-sm text-muted-foreground">
              By {plan.retirementAge} it costs you about {Math.round(impact.timesPrice * 10) / 10}{' '}
              times its price in today's dollars, because that money would have kept growing until
              then.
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

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="grid content-start gap-0.5 rounded-lg border px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className="text-xs text-muted-foreground">{detail}</dd>
    </div>
  )
}
