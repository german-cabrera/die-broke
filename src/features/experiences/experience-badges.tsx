import { FlameIcon, StarIcon, UsersRoundIcon } from 'lucide-react'

import type { Experience } from '@/data'
import { cn } from '@/lib/utils'

import { intensityNames } from './groups'
import { priorityLabels, statusLabels } from './labels'

const statusTone: Record<Experience['status'], string> = {
  idea: 'bg-foreground/[0.07] text-muted-foreground',
  planned: 'bg-sky-400/15 text-sky-300',
  booked: 'bg-brand/15 text-brand',
  done: 'bg-positive/15 text-positive',
}

const badge = 'inline-flex h-5 items-center gap-1 rounded-full px-2 text-[0.7rem] font-medium'

/**
 * An experience's details at a glance: its status, how physical it is, who
 * it's with, a must, and its rating once done.
 */
export function ExperienceBadges({
  experience,
  className,
}: {
  experience: Experience
  className?: string
}) {
  const { status, intensity, people, priority, rating } = experience
  return (
    <ul className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <li className={cn(badge, statusTone[status])}>
        {statusLabels[status]}
        {status === 'done' && rating !== null && (
          <span className="inline-flex items-center gap-0.5" aria-label={`rated ${rating} of 5`}>
            · {rating}
            <StarIcon className="size-2.5 fill-current" aria-hidden />
          </span>
        )}
      </li>
      {priority !== 'want' && (
        <li
          className={cn(
            badge,
            priority === 'must'
              ? 'bg-experience/15 text-experience'
              : 'border border-dashed border-border text-muted-foreground',
          )}
        >
          {priority === 'must' && <FlameIcon className="size-3" aria-hidden />}
          {priorityLabels[priority]}
        </li>
      )}
      <li className={cn(badge, 'bg-foreground/[0.05] text-muted-foreground')}>
        <Intensity level={intensity} />
        {intensityNames[intensity - 1]}
      </li>
      {people && (
        <li className={cn(badge, 'max-w-48 bg-foreground/[0.05] text-muted-foreground')}>
          <UsersRoundIcon className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{people}</span>
        </li>
      )}
    </ul>
  )
}

/** Five rising bars, as many lit as the experience is physical. */
function Intensity({ level }: { level: number }) {
  return (
    <span className="flex items-end gap-px" aria-hidden>
      {[1, 2, 3, 4, 5].map((bar) => (
        <span
          key={bar}
          className={cn('w-[2px] rounded-full', bar <= level ? 'bg-current' : 'bg-current/25')}
          style={{ height: 3 + bar * 1.5 }}
        />
      ))}
    </span>
  )
}
