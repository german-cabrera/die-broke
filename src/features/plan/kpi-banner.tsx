import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  ChevronDownIcon,
  PencilIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { formatCentsCompact } from '@/lib/money'
import { useTweened } from '@/lib/use-tweened'

import type { KpiDetails } from './kpi-details'
import { formatKpiAmount, kpiChange, type Kpi } from './kpis'

/** How long the pointer rests on a number before its details open, and leaves before they close. */
const OPEN_DELAY = 250
const CLOSE_DELAY = 150

interface KpiBannerProps {
  ref?: Ref<HTMLDivElement>
  /** null until there's a plan to measure. */
  kpis: Kpi[] | null
  /** The numbers before the latest edits, to show what moved; null for no comparison. */
  before: Kpi[] | null
  /** What each number opens into, by its key. */
  details: Record<string, KpiDetails>
  editing: boolean
  onEdit: () => void
  onDone: () => void
  onHideChanges: () => void
}

/**
 * The headline numbers, pinned to the top of the screen. Each opens into its
 * details: resting the pointer on it shows them, and a click, tap or Enter
 * keeps them open. After edits each number shows how far it moved, until
 * the changes are hidden or the editor is opened again.
 */
export function KpiBanner({
  ref,
  kpis,
  before,
  details,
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
    <div ref={ref} className="pinned-bar z-50 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <dl className="grid min-w-0 flex-1 auto-cols-[minmax(9.5rem,1fr)] grid-flow-col divide-x divide-border overflow-x-auto">
          {kpis === null ? (
            <div className="py-2 text-sm text-muted-foreground">
              Your numbers show up here once you fill in your plan.
            </div>
          ) : (
            kpis.map((k) => (
              <KpiTile
                key={k.key}
                kpi={k}
                before={before?.find((b) => b.key === k.key)}
                details={details[k.key]}
              />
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
            <Button size="lg" onClick={onEdit} aria-label="Edit plan">
              <PencilIcon data-icon="inline-start" />
              <span className="hidden sm:inline">Edit plan</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

const mix = (from: number, to: number, t: number) => from + (to - from) * t

/** One headline number, with how far it moved since `before`, opening into its details when there are some. */
export function KpiTile({
  kpi,
  before,
  details,
}: {
  kpi: Kpi
  before: Kpi | undefined
  details: KpiDetails | undefined
}) {
  const change = kpiChange(kpi, before)
  const value = kpi.amount === null ? kpi.text : formatKpiAmount(kpi.amount, kpi.per)
  const tile = (
    <div className="relative grid content-start gap-0.5 overflow-hidden px-4 py-1">
      {change && (
        // Keyed by the value, so it flashes again every time the value moves.
        <span
          key={kpi.amount ?? kpi.text}
          className="pointer-events-none absolute inset-0 rounded-lg bg-brand/15 duration-1000 animate-out fade-out fill-mode-forwards"
          aria-hidden
        />
      )}
      <dt className="flex min-w-0 items-center gap-1 text-xs font-medium text-muted-foreground">
        <span className="truncate">{kpi.label}</span>
        {details && <ChevronDownIcon className="size-3 shrink-0 opacity-60" aria-hidden />}
      </dt>
      <dd
        className={`flex items-center gap-1.5 text-[1.4rem] leading-8 font-semibold tracking-tight tabular-nums ${kpi.warning ? 'text-destructive' : ''}`}
      >
        {kpi.warning && <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />}
        {kpi.amount === null ? kpi.text : <Amount cents={kpi.amount} per={kpi.per} />}
      </dd>
      <dd
        className={`truncate text-xs ${kpi.good && !change ? 'text-positive' : 'text-muted-foreground'}`}
      >
        {change ? <Change change={change} /> : kpi.detail}
      </dd>
    </div>
  )
  if (!details) return tile
  return (
    <WithDetails label={kpi.label} value={value} warning={kpi.warning} details={details}>
      {tile}
    </WithDetails>
  )
}

/**
 * A tile that opens into its details. A mouse resting on it opens them and
 * leaving closes them, so they can be skimmed one after another; a click,
 * tap or Enter keeps them open until clicked again, Escape or a click
 * elsewhere. The tile's numbers stay a description list; a button laid over
 * the whole tile does the opening.
 */
function WithDetails({
  label,
  value,
  warning,
  details,
  children,
}: {
  label: string
  value: string
  warning: boolean
  details: KpiDetails
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  // Opened by a click rather than by resting on it: it stays when the pointer leaves.
  const [pinned, setPinned] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const anchor = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  // Escape closes the details from inside them: focus goes back to the tile.
  const escaped = useRef(false)
  const contentId = useId()
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const after = (ms: number, then: () => void) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(then, ms)
  }
  const rest = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') after(OPEN_DELAY, () => setOpen(true))
  }
  const leave = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && !pinned) after(CLOSE_DELAY, () => setOpen(false))
  }
  const close = () => {
    window.clearTimeout(timer.current)
    setOpen(false)
    setPinned(false)
  }
  const toggle = () => {
    window.clearTimeout(timer.current)
    if (open && pinned) close()
    else {
      setOpen(true)
      setPinned(true)
    }
  }

  return (
    <Popover open={open} onOpenChange={(next) => !next && close()}>
      <PopoverAnchor asChild>
        <div ref={anchor} className="group relative" onPointerEnter={rest} onPointerLeave={leave}>
          {children}
          <button
            ref={button}
            type="button"
            aria-expanded={open}
            aria-controls={open ? contentId : undefined}
            aria-label={`${label}: ${value}. Details`}
            onClick={toggle}
            className="absolute inset-x-1 -inset-y-1 cursor-pointer rounded-lg outline-none group-hover:bg-foreground/[0.04] focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:bg-foreground/[0.06]"
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        id={contentId}
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="z-[60] w-80 max-w-[calc(100vw-24px)]"
        // Resting the pointer shouldn't pull the keyboard focus away from the page.
        onOpenAutoFocus={(event) => !pinned && event.preventDefault()}
        // The tile's own button opens and closes it.
        onInteractOutside={(event) => {
          if (event.target instanceof Node && anchor.current?.contains(event.target)) {
            event.preventDefault()
          }
        }}
        onEscapeKeyDown={() => {
          escaped.current = true
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (escaped.current) button.current?.focus()
          escaped.current = false
        }}
        onPointerEnter={() => window.clearTimeout(timer.current)}
        onPointerLeave={leave}
      >
        <DetailsBody label={label} value={value} warning={warning} details={details} />
      </PopoverContent>
    </Popover>
  )
}

function DetailsBody({
  label,
  value,
  warning,
  details,
}: {
  label: string
  value: string
  warning: boolean
  details: KpiDetails
}) {
  return (
    <div className="grid gap-3">
      <div className="border-b border-border pb-3">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p
          className={`font-heading text-2xl font-semibold tracking-tight tabular-nums ${warning ? 'text-destructive' : ''}`}
        >
          {value}
        </p>
      </div>
      {details.rows.length > 0 && (
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-sm">
          {details.rows.map((row) => (
            <div
              key={row.label}
              className={`col-span-2 grid grid-cols-subgrid ${row.total ? 'border-t pt-1.5 font-medium' : ''}`}
            >
              <dt className={row.total ? '' : 'text-muted-foreground'}>{row.label}</dt>
              <dd className="text-right tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="rounded-lg bg-foreground/[0.04] px-3 py-2.5 text-xs leading-relaxed text-pretty text-muted-foreground">
        {details.note}
      </p>
    </div>
  )
}

/** Counts to each new amount instead of jumping to it. */
function Amount({ cents, per }: { cents: number; per: Kpi['per'] }) {
  const shown = useTweened(cents, mix, 700)
  return formatKpiAmount(shown, per)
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
