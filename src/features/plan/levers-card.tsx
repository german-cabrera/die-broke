import { TriangleAlertIcon } from 'lucide-react'

import { formatCentsCompact } from '@/lib/money'
import { cn } from '@/lib/utils'

import { leverInsight, monthly, retiringAt, type Lever, type PlanLevers } from './levers'

/**
 * What moves your plan: what you could spend once retired at your
 * retirement age and a few either side, a sentence on the lever that
 * matters most, and what returns or a little more saved would change.
 * Amounts are a month, in today's dollars, like the banner's.
 */
export function LeversCard({ levers }: { levers: PlanLevers }) {
  const { retirementAge, plannedCents, ages } = levers
  const [lead, ...rest] = leverInsight(levers)
  return (
    <section
      aria-labelledby="levers-heading"
      className="grid gap-5 rounded-xl border bg-card p-5 sm:p-6"
    >
      <header className="grid gap-1">
        <h2 id="levers-heading" className="font-heading text-lg font-semibold">
          What moves your plan
        </h2>
        <p className="text-sm text-muted-foreground">
          What you could spend a month once retired, in today's dollars, against the{' '}
          {formatCentsCompact(monthly(plannedCents))} you plan to spend.
        </p>
      </header>

      <div className="grid gap-3">
        <ol aria-label="Retiring at each age" className="grid gap-2 sm:grid-cols-5">
          {ages.map((option) => (
            <AgeTile
              key={option.age}
              label={retiringAt(option.age, levers.startAge)}
              couldSpendCents={option.couldSpendCents}
              plannedCents={plannedCents}
              yours={option.age === retirementAge}
            />
          ))}
        </ol>
        <div className="grid gap-1 text-sm">
          <p className="font-medium">{lead}</p>
          {rest.map((sentence) => (
            <p key={sentence} className="text-muted-foreground">
              {sentence}
            </p>
          ))}
        </div>
      </div>

      <LeverTable levers={levers} />
    </section>
  )
}

function AgeTile({
  label,
  couldSpendCents,
  plannedCents,
  yours,
}: {
  label: string
  couldSpendCents: number | null
  plannedCents: number
  yours: boolean
}) {
  const spareCents =
    couldSpendCents === null
      ? null
      : Number.isFinite(couldSpendCents)
        ? monthly(couldSpendCents) - monthly(plannedCents)
        : Infinity
  const short = spareCents === null || spareCents < 0
  return (
    // A row on a phone, a tile beside the others on a wider screen.
    <li
      aria-current={yours ? 'true' : undefined}
      className={cn(
        'grid grid-cols-[7rem_minmax(0,1fr)_auto] items-baseline gap-x-3 rounded-lg border px-3 py-2 sm:grid-cols-1 sm:gap-0.5',
        yours && 'border-foreground ring-1 ring-foreground',
      )}
    >
      <span className="truncate text-xs text-muted-foreground">
        {label === 'now' ? 'Now' : label.replace('at', 'At')}
        {yours && ', your plan'}
      </span>
      <span className="text-lg font-semibold tracking-tight tabular-nums sm:text-xl">
        {couldSpendCents === null
          ? '–'
          : Number.isFinite(couldSpendCents)
            ? formatCentsCompact(monthly(couldSpendCents))
            : 'No limit'}
      </span>
      <span
        className={cn(
          'flex items-center gap-1 text-xs tabular-nums',
          short ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {short && <TriangleAlertIcon className="size-3.5 shrink-0" aria-hidden />}
        {spareCents === null
          ? 'Short spending nothing'
          : spareCents === Infinity
            ? 'Covers your plan'
            : spareCents < 0
              ? `${formatCentsCompact(-spareCents)} short`
              : `${formatCentsCompact(spareCents)} to spare`}
      </span>
    </li>
  )
}

function LeverTable({ levers }: { levers: PlanLevers }) {
  const [planned, ...changes] = levers.levers
  return (
    // Narrower than the card, so each row reads across without a long gap.
    <div className="grid max-w-2xl gap-2">
      <h3 className="text-sm font-medium">What else moves it</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="py-1 text-left font-normal">
              If
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              Could spend at {levers.retirementAge}
            </th>
            <th scope="col" className="py-1 pl-4 text-right font-normal">
              Earliest you could retire
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {[planned, ...changes].map((lever) => (
            <tr key={lever.key}>
              <th scope="row" className="py-2 text-left font-normal">
                <span className="block">{lever.label}</span>
                <span className="block text-xs text-muted-foreground">{lever.detail}</span>
              </th>
              <td className="py-2 text-right tabular-nums">
                <span className="block">{spendText(lever.couldSpendCents)}</span>
                {lever !== planned && (
                  <span className="block text-xs text-muted-foreground">
                    {spendChange(lever.couldSpendCents, planned.couldSpendCents)}
                  </span>
                )}
              </td>
              <td className="py-2 pl-4 text-right tabular-nums">
                <span className="block">{earliestText(lever, levers)}</span>
                {lever !== planned && (
                  <span className="block text-xs text-muted-foreground">
                    {ageChange(lever.earliestAge, planned.earliestAge)}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function spendText(cents: number | null): string {
  if (cents === null) return '–'
  return Number.isFinite(cents) ? `${formatCentsCompact(monthly(cents))}/mo` : 'No limit'
}

/** "+$120" against the plan as it is, or nothing when either has no amount. */
function spendChange(cents: number | null, plannedCents: number | null): string {
  if (cents === null || plannedCents === null) return ''
  if (!Number.isFinite(cents) || !Number.isFinite(plannedCents)) return ''
  const change = monthly(cents) - monthly(plannedCents)
  if (change === 0) return 'Same'
  return `${change > 0 ? '+' : '−'}${formatCentsCompact(Math.abs(change))}`
}

function earliestText(lever: Lever, levers: PlanLevers): string {
  if (lever.earliestAge === null) return `Not by ${levers.endAge}`
  return lever.earliestAge === levers.startAge ? 'Now' : String(lever.earliestAge)
}

/** "2 years sooner" against the plan as it is. */
function ageChange(age: number | null, plannedAge: number | null): string {
  if (age === null || plannedAge === null) return ''
  const change = age - plannedAge
  if (change === 0) return 'Same'
  const years = Math.abs(change) === 1 ? 'a year' : `${Math.abs(change)} years`
  return `${years} ${change < 0 ? 'sooner' : 'later'}`
}
