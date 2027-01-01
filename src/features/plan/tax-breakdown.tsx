import { WalletCardsIcon } from 'lucide-react'

import { SectionHeading } from '@/components/section-heading'
import { afterTaxCents, type TaxTreatment } from '@/engine'
import { formatCentsCompact } from '@/lib/money'

import { taxGroups } from './tax-groups'

interface TaxBreakdownProps {
  byTax: Record<TaxTreatment, number>
  taxRate: number
}

/**
 * Today's money split into cash and brokerage, pre-tax and Roth: a thin
 * segmented bar (no text, per the data-viz guidelines) with a legend that
 * carries every name, amount and share.
 */
export function TaxBreakdown({ byTax, taxRate }: TaxBreakdownProps) {
  const totalCents = byTax.taxable + byTax.preTax + byTax.roth
  if (totalCents <= 0) return null
  const parts = taxGroups
    .map((group) => ({ ...group, cents: byTax[group.key] }))
    .filter((part) => part.cents > 0)
  const share = (cents: number) => `${Math.round((cents / totalCents) * 100)}%`

  return (
    <section className="grid content-start gap-3" aria-label="Your money today">
      <SectionHeading
        level={3}
        icon={WalletCardsIcon}
        title="Your money today"
        actions={
          <p className="text-sm leading-8 text-muted-foreground">
            <span className="font-medium text-foreground">{formatCentsCompact(totalCents)}</span>,
            about {formatCentsCompact(afterTaxCents(byTax, taxRate))} after tax
          </p>
        }
      />
      <div
        role="img"
        aria-label={parts
          .map((part) => `${part.label} ${formatCentsCompact(part.cents)}, ${share(part.cents)}`)
          .join('; ')}
        className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full"
      >
        {parts.map((part) => (
          <div
            key={part.key}
            className="h-full basis-0"
            style={{ flexGrow: part.cents, backgroundColor: part.color }}
            title={`${part.label}: ${formatCentsCompact(part.cents)} (${share(part.cents)})`}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: part.color }}
              aria-hidden
            />
            <span className="text-muted-foreground">{part.label}</span>
            <span className="font-medium">{formatCentsCompact(part.cents)}</span>
            <span className="text-muted-foreground">{share(part.cents)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
