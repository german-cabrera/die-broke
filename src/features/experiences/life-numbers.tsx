import { Button } from '@/components/ui/button'
import { KpiTile } from '@/features/plan/kpi-banner'
import type { KpiDetails } from '@/features/plan/kpi-details'
import { describeChanges, kpiChange, type Kpi } from '@/features/plan/kpis'

/**
 * The plan's numbers an experience moves, all measured when you retire.
 * Not what's left at the end: decades of growth make any change look huge
 * there.
 */
const shownKeys = ['need', 'onPace', 'couldSpend']

interface LifeNumbersProps {
  kpis: Kpi[]
  /** The numbers before your last change, to show what it moved; null for no comparison. */
  before: Kpi[] | null
  details: Record<string, KpiDetails>
  onHideChanges: () => void
}

/**
 * Your plan's headline numbers, pinned to the top while you plan your
 * experiences, the same tiles as on the Plan tab. After a change each one
 * shows how far it moved, until the changes are hidden.
 */
export function LifeNumbers({ kpis, before, details, onHideChanges }: LifeNumbersProps) {
  const shown = kpis.filter((k) => shownKeys.includes(k.key))
  const beforeOf = (key: string) => before?.find((b) => b.key === key)
  const changed = shown.some((k) => kpiChange(k, beforeOf(k.key)))
  return (
    <div className="sticky top-0 z-40 -mx-4 border-b bg-background/85 px-4 py-3 backdrop-blur supports-backdrop-filter:bg-background/70">
      <div className="flex flex-wrap items-center gap-3">
        <dl className="grid min-w-0 flex-1 auto-cols-[minmax(8.5rem,1fr)] grid-flow-col gap-2 overflow-x-auto pb-0.5">
          {shown.map((k) => (
            <KpiTile key={k.key} kpi={k} before={beforeOf(k.key)} details={details[k.key]} />
          ))}
        </dl>
        {changed && (
          <div className="flex items-center gap-2">
            <p className="hidden text-xs text-muted-foreground sm:block">Since your last change</p>
            <Button variant="ghost" size="sm" onClick={onHideChanges}>
              Hide changes
            </Button>
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {before && changed ? describeChanges(shown, before) : ''}
      </p>
    </div>
  )
}
