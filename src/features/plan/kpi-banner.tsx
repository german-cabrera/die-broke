import { ArrowDownRightIcon, ArrowUpRightIcon, PencilIcon, TriangleAlertIcon } from 'lucide-react'
import type { Ref } from 'react'

import { Button } from '@/components/ui/button'
import { formatCentsCompact } from '@/lib/money'
import { useTweened } from '@/lib/use-tweened'

import { formatKpiAmount, kpiChange, type Kpi } from './kpis'

interface KpiBannerProps {
  ref?: Ref<HTMLDivElement>
  /** null until there's a plan to measure. */
  kpis: Kpi[] | null
  /** The numbers before the latest edits, to show what moved; null for no comparison. */
  before: Kpi[] | null
  editing: boolean
  onEdit: () => void
  onDone: () => void
  onHideChanges: () => void
}

/**
 * The headline numbers, pinned to the top of the screen. After edits each
 * one shows how far it moved, until the changes are hidden or the editor is
 * opened again.
 */
export function KpiBanner({
  ref,
  kpis,
  before,
  editing,
  onEdit,
  onDone,
  onHideChanges,
}: KpiBannerProps) {
  const changed =
    kpis !== null &&
    before !== null &&
    kpis.some((k) =>
      kpiChange(
        k,
        before.find((b) => b.key === k.key),
      ),
    )
  return (
    <div
      ref={ref}
      className="sticky top-0 z-50 -mx-4 border-b bg-background/85 px-4 py-3 backdrop-blur supports-backdrop-filter:bg-background/70"
    >
      <div className="flex flex-wrap items-center gap-3">
        <dl className="grid min-w-0 flex-1 auto-cols-[minmax(8.5rem,1fr)] grid-flow-col gap-2 overflow-x-auto pb-0.5">
          {kpis === null ? (
            <div className="text-sm text-muted-foreground">
              Your numbers show up here once you fill in your plan.
            </div>
          ) : (
            kpis.map((k) => (
              <KpiTile key={k.key} kpi={k} before={before?.find((b) => b.key === k.key)} />
            ))
          )}
        </dl>
        <div className="flex items-center gap-2">
          {changed && !editing && (
            <Button variant="ghost" size="sm" onClick={onHideChanges}>
              Hide changes
            </Button>
          )}
          {editing ? (
            <Button size="lg" onClick={onDone}>
              Done
            </Button>
          ) : (
            <Button size="lg" onClick={onEdit}>
              <PencilIcon data-icon="inline-start" />
              Edit plan
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

const mix = (from: number, to: number, t: number) => from + (to - from) * t

function KpiTile({ kpi, before }: { kpi: Kpi; before: Kpi | undefined }) {
  const change = kpiChange(kpi, before)
  return (
    <div className="relative grid content-start gap-0.5 overflow-hidden rounded-lg border bg-card px-3 py-2">
      {change && (
        // Keyed by the value, so it flashes again every time the value moves.
        <span
          key={kpi.amount ?? kpi.text}
          className="pointer-events-none absolute inset-0 bg-foreground/10 duration-1000 animate-out fade-out fill-mode-forwards"
          aria-hidden
        />
      )}
      <dt className="truncate text-xs text-muted-foreground">{kpi.label}</dt>
      <dd
        className={`flex items-center gap-1 text-xl font-semibold tracking-tight tabular-nums ${kpi.warning ? 'text-destructive' : ''}`}
      >
        {kpi.warning && <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />}
        {kpi.amount === null ? kpi.text : <Amount cents={kpi.amount} perYear={kpi.perYear} />}
      </dd>
      <dd className="truncate text-xs text-muted-foreground">
        {change ? <Change change={change} /> : kpi.detail}
      </dd>
    </div>
  )
}

/** Counts to each new amount instead of jumping to it. */
function Amount({ cents, perYear }: { cents: number; perYear: boolean }) {
  const shown = useTweened(cents, mix, 700)
  return formatKpiAmount(shown, perYear)
}

function Change({ change }: { change: NonNullable<ReturnType<typeof kpiChange>> }) {
  if (change.delta === null) return <span className="text-foreground">Was {change.was}</span>
  const Arrow = change.delta > 0 ? ArrowUpRightIcon : ArrowDownRightIcon
  return (
    <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
      <Arrow className="size-3.5" aria-hidden />
      {formatCentsCompact(Math.abs(change.delta))}
      {change.was && <span className="font-normal text-muted-foreground"> · was {change.was}</span>}
    </span>
  )
}
