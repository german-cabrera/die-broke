import { LightbulbIcon, SlidersHorizontalIcon, TriangleAlertIcon } from 'lucide-react'

import { SectionHeading } from '@/components/section-heading'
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
  // The meters share one scale: the most any of these ages could spend.
  const scaleCents = Math.max(
    plannedCents,
    ...ages.map((a) =>
      a.couldSpendCents !== null && Number.isFinite(a.couldSpendCents) ? a.couldSpendCents : 0,
    ),
  )
  return (
    <section aria-labelledby="levers-heading" className="grid gap-6 surface p-5 sm:p-6">
      <SectionHeading
        id="levers-heading"
        icon={SlidersHorizontalIcon}
        title="What moves your plan"
        description={
          <>
            What you could spend a month once retired, in today's dollars, against the{' '}
            <span className="font-medium text-foreground">
              {formatCentsCompact(monthly(plannedCents))}
            </span>{' '}
            you plan to spend.
          </>
        }
      />

      <ol aria-label="Retiring at each age" className="grid gap-2 sm:grid-cols-5">
        {ages.map((option) => (
          <AgeTile
            key={option.age}
            label={retiringAt(option.age, levers.startAge)}
            couldSpendCents={option.couldSpendCents}
            plannedCents={plannedCents}
            scaleCents={scaleCents}
            yours={option.age === retirementAge}
          />
        ))}
      </ol>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-10">
        <div className="flex gap-3 rounded-xl border border-brand/20 bg-brand/[0.07] p-4 text-sm">
          <LightbulbIcon className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
          <div className="grid gap-1.5">
            <p className="font-medium text-pretty">{lead}</p>
            {rest.map((sentence) => (
              <p key={sentence} className="text-pretty text-muted-foreground">
                {sentence}
              </p>
            ))}
          </div>
        </div>
        <LeverTable levers={levers} />
      </div>
    </section>
  )
}

function AgeTile({
  label,
  couldSpendCents,
  plannedCents,
  scaleCents,
  yours,
}: {
  label: string
  couldSpendCents: number | null
  plannedCents: number
  /** The amount a full meter stands for. */
  scaleCents: number
  yours: boolean
}) {
  const spareCents =
    couldSpendCents === null
      ? null
      : Number.isFinite(couldSpendCents)
        ? monthly(couldSpendCents) - monthly(plannedCents)
        : Infinity
  const short = spareCents === null || spareCents < 0
  const fill =
    couldSpendCents === null || scaleCents <= 0
      ? 0
      : Number.isFinite(couldSpendCents)
        ? Math.min(1, couldSpendCents / scaleCents)
        : 1
  const plan = scaleCents > 0 ? Math.min(1, plannedCents / scaleCents) : 0
  return (
    // A row on a phone, a tile beside the others on a wider screen.
    <li
      aria-current={yours ? 'true' : undefined}
      className={cn(
        'tile grid grid-cols-[7rem_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-2 px-3.5 py-3 sm:grid-cols-1 sm:gap-y-1',
        yours && 'border-brand/50 bg-brand/[0.08] ring-1 ring-brand/40',
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <span className="truncate">{label === 'now' ? 'Now' : label.replace('at', 'At')}</span>
        {yours && (
          <span className="shrink-0 rounded-full bg-brand/20 px-1.5 py-px text-[0.65rem] font-medium text-brand">
            Your plan
          </span>
        )}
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
      {/* What it could spend against what you plan: the tick is your plan. */}
      <span
        className="relative col-span-3 h-1.5 rounded-full bg-foreground/10 sm:col-span-1 sm:mt-1"
        aria-hidden
      >
        <span
          className={cn(
            'absolute inset-y-0 left-0 rounded-full transition-[width] duration-500',
            short ? 'bg-destructive/80' : 'bg-brand',
          )}
          style={{ width: `${fill * 100}%` }}
        />
        <span
          className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: `${plan * 100}%` }}
        />
      </span>
    </li>
  )
}

function LeverTable({ levers }: { levers: PlanLevers }) {
  const [planned, ...changes] = levers.levers
  return (
    <div className="grid gap-1">
      <h3 className="text-sm font-medium">What else moves it</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="py-1.5 text-left font-normal">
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
        <tbody className="divide-y divide-border">
          {[planned, ...changes].map((lever) => (
            <tr key={lever.key}>
              <th scope="row" className="py-2.5 text-left font-normal">
                <span className="block">{lever.label}</span>
                <span className="block text-xs text-muted-foreground">{lever.detail}</span>
              </th>
              <td className="py-2.5 text-right tabular-nums">
                <span className="block">{spendText(lever.couldSpendCents)}</span>
                {lever !== planned && (
                  <ChangeText text={spendChange(lever.couldSpendCents, planned.couldSpendCents)} />
                )}
              </td>
              <td className="py-2.5 pl-4 text-right tabular-nums">
                <span className="block">{earliestText(lever, levers)}</span>
                {lever !== planned && (
                  <ChangeText text={ageChange(lever.earliestAge, planned.earliestAge)} />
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

/** A change against the plan as it is: green when it helps, red when it costs. */
function ChangeText({ text }: { text: string }) {
  const good = text.startsWith('+') || text.endsWith('sooner')
  const bad = text.startsWith('−') || text.endsWith('later')
  return (
    <span
      className={cn(
        'block text-xs',
        good ? 'text-positive' : bad ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {text}
    </span>
  )
}
