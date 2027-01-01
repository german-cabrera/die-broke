import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface SectionHeadingProps {
  title: ReactNode
  description?: ReactNode
  /** A small icon in the accent, beside the title. */
  icon?: LucideIcon
  /** For aria-labelledby on the section. */
  id?: string
  /** Buttons or switches on the right. */
  actions?: ReactNode
  /** h2 for a page section, h3 inside one. */
  level?: 2 | 3
  className?: string
}

/** A section's title, with what it's for and its controls: the same on every card. */
export function SectionHeading({
  title,
  description,
  icon: Icon,
  id,
  actions,
  level = 2,
  className,
}: SectionHeadingProps) {
  const Heading = level === 2 ? 'h2' : 'h3'
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-x-6 gap-y-3', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-brand/10 text-brand shadow-[inset_0_1px_0_0_oklch(1_0_0/6%)]">
            <Icon className="size-4" aria-hidden />
          </span>
        )}
        <div className="grid min-w-0 gap-0.5">
          <Heading
            id={id}
            className={cn(
              'font-heading font-semibold tracking-tight',
              level === 2 ? 'text-lg leading-8' : 'text-sm leading-8',
            )}
          >
            {title}
          </Heading>
          {description && (
            <p className="max-w-3xl text-sm text-pretty text-muted-foreground">{description}</p>
          )}
        </div>
      </div>
      {actions}
    </div>
  )
}
