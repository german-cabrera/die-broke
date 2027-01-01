import { useId } from 'react'

import { cn } from '@/lib/utils'

/**
 * The mark: the arc of a Die With Zero life, money climbing to a peak and
 * then spent down on purpose, with the peak marked.
 */
export function LogoMark({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="oklch(0.72 0.17 292)" />
          <stop offset="1" stopColor="oklch(0.5 0.2 280)" />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.28" />
          <stop offset="0.5" stopColor="white" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${id}-bg)`} />
      <rect width="32" height="32" rx="9" fill={`url(#${id}-shine)`} />
      <path
        d="M6.5 23.5C9.5 14 12.5 9.5 16 9.5c3.6 0 6.3 5.2 9.5 14"
        fill="none"
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle
        cx="16"
        cy="9.5"
        r="3.4"
        fill="oklch(0.88 0.12 80)"
        stroke="white"
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** The mark with the name beside it. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="font-heading text-[1.05rem] font-semibold tracking-tight">Die Broke</span>
    </span>
  )
}
