import { TriangleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import type { Plan, Projection } from '@/engine'
import { formatCentsCompact } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { shownAt, type Dollars } from './dollars'

interface ProjectionSummaryProps {
  plan: Plan
  /** In the dollars being shown. */
  projection: Projection
  /** From spendableEveryYear and spendableThisYear, always in today's dollars. */
  spendable: { everyYear: number | null; thisYear: number | null }
  dollars: Dollars
}

/** The headline numbers above the chart. */
export function ProjectionSummary({
  plan,
  projection,
  spendable,
  dollars,
}: ProjectionSummaryProps) {
  const { peak, depletionAge, floorBreachAge, endingCents } = projection.summary
  // The target is for the end of the plan, a year after endAge starts.
  const targetCents = shownAt(dollars, plan)(plan.targetEndingCents, plan.endAge + 1)
  const assumedReturn = `Assumes ${fractionToInput(projection.expectedReturn)}% a year before inflation`

  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <Tile
        label="Peak"
        value={formatCentsCompact(peak.balanceCents)}
        detail={peak.age === plan.startAge ? 'This year' : `At age ${peak.age}`}
      />
      <Tile
        label="Money runs out"
        value={depletionAge === null ? 'Never' : <Warning>At {depletionAge}</Warning>}
        detail={
          floorBreachAge !== null && plan.floorCents > 0
            ? `Below your safety cushion from ${floorBreachAge}`
            : depletionAge === null
              ? `Lasts past ${plan.endAge}`
              : `Your plan ends at ${plan.endAge}`
        }
      />
      <Tile
        label={`Left at ${plan.endAge}`}
        value={formatCentsCompact(endingCents)}
        detail={
          endingCents >= targetCents
            ? `Target ${formatCentsCompact(targetCents)}`
            : `Short of your ${formatCentsCompact(targetCents)} target`
        }
      />
      <Tile
        label="Spendable"
        value={spendableValue(spendable.everyYear)}
        detail={
          <>
            {spendableDetail(spendable)}
            <br />
            {assumedReturn}
            {dollars === 'future' && (
              <>
                <br />
                In today's dollars
              </>
            )}
          </>
        }
      />
    </dl>
  )
}

function Tile({ label, value, detail }: { label: string; value: ReactNode; detail: ReactNode }) {
  return (
    <div className="grid content-start gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold">{value}</dd>
      <dd className="text-xs text-muted-foreground">{detail}</dd>
    </div>
  )
}

/** A status shown with an icon and words, never color alone. */
function Warning({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-destructive">
      <TriangleAlertIcon className="size-4" aria-hidden />
      {children}
    </span>
  )
}

function spendableValue(everyYear: number | null): ReactNode {
  if (everyYear === null) return '–'
  if (everyYear === Infinity) return 'No limit'
  const amount = formatCentsCompact(Math.abs(everyYear))
  return everyYear < 0 ? <Warning>Cut {amount}/yr</Warning> : `+${amount}/yr`
}

function spendableDetail({ everyYear, thisYear }: ProjectionSummaryProps['spendable']): string {
  if (everyYear === null) return 'No change to spending gets this on track'
  if (everyYear < 0) return 'To stay above your safety cushion and reach your target'
  if (thisYear === null || thisYear === Infinity || thisYear < 0) return 'More every year'
  return `Or ${formatCentsCompact(thisYear)} this year only`
}
