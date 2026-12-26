import type { CSSProperties, Ref } from 'react'

import type { YearRow } from '@/engine'
import type { ChartPoint } from '@/features/plan/chart-data'
import { formatCentsCompact } from '@/lib/money'

import { yearBridge } from './year-bridge'

interface YearCardProps {
  ref?: Ref<HTMLDivElement>
  row: YearRow
  experiences: ChartPoint['experiences']
  className?: string
  style?: CSSProperties
}

/**
 * One year at a glance: how its start became its end, as bars that grow
 * right for money in and left for money out, all on the same scale. Below,
 * what never reached your accounts: income, taxes and what you lived on.
 */
export function YearCard({ ref, row, experiences, className = '', style }: YearCardProps) {
  const steps = yearBridge(row)
  const largest = Math.max(...steps.map((step) => Math.abs(step.cents)), 1)
  const outside = [
    { label: 'Income', cents: row.incomeCents },
    { label: 'Taxes', cents: row.taxesCents },
    { label: 'Lived on', cents: row.livingCents },
    { label: 'Other costs', cents: row.spendingCents },
    ...experiences.map((e) => ({ label: e.title, cents: e.costCents })),
  ].filter((item) => item.cents !== 0)

  return (
    <div
      ref={ref}
      className={`grid gap-2 rounded-lg border bg-popover/95 p-3 text-xs text-popover-foreground shadow-lg backdrop-blur ${className}`}
      style={style}
    >
      <Total label="Start" cents={row.startCents} />
      <ul className="grid gap-1.5" aria-label="What changed">
        {steps.map((step) => (
          <li
            key={step.key}
            className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.75rem] items-center gap-2"
          >
            <span className="leading-tight">
              {step.label}
              {step.note && <span className="block text-muted-foreground">{step.note}</span>}
            </span>
            <Bar share={step.cents / largest} />
            <span className="text-right font-medium tabular-nums">{signed(step.cents)}</span>
          </li>
        ))}
      </ul>
      <Total label="End" cents={row.endCents} className="border-t pt-2" />
      {outside.length > 0 && (
        <p className="leading-relaxed text-muted-foreground">
          {outside.map((item, i) => (
            <span key={item.label} className="whitespace-nowrap">
              {i > 0 && ' · '}
              {item.label}{' '}
              <span className="text-popover-foreground tabular-nums">
                {formatCentsCompact(item.cents)}
              </span>
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

function Total({
  label,
  cents,
  className = '',
}: {
  label: string
  cents: number
  className?: string
}) {
  return (
    <p className={`flex justify-between font-medium ${className}`}>
      <span>{label}</span>
      <span className="tabular-nums">{formatCentsCompact(cents)}</span>
    </p>
  )
}

/**
 * A bar from the middle line: right for money in, left for money out. The
 * end away from the line is rounded; the end on it stays square.
 */
function Bar({ share }: { share: number }) {
  const width = `max(2px, ${Math.abs(share) * 50}%)`
  return (
    <span className="relative h-2" aria-hidden>
      <span className="absolute inset-y-[-3px] left-1/2 w-px bg-border" />
      <span
        className={`absolute inset-y-0 bg-foreground/70 ${share >= 0 ? 'left-1/2 rounded-r-[4px]' : 'right-1/2 rounded-l-[4px]'}`}
        style={{ width }}
      />
    </span>
  )
}

/** "+$28K" or "−$68K". */
const signed = (cents: number) => `${cents < 0 ? '−' : '+'}${formatCentsCompact(Math.abs(cents))}`
