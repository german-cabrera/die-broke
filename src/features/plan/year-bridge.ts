import type { YearRow } from '@/engine'
import { formatCentsCompact } from '@/lib/money'

export interface BridgeStep {
  key: 'saved' | 'unspent' | 'withdrawn' | 'growth'
  label: string
  /** Added to your accounts, or taken out when negative. */
  cents: number
  note?: string
}

/**
 * How a year's start became its end, step by step: what you saved (your
 * employer's match included), income you didn't spend, what you withdrew
 * (tax on 401k money included) and growth. Start plus the steps is the
 * end. What you lived on and paid in tax on your pay never reached your
 * accounts, so neither is a step.
 */
export function yearBridge(row: YearRow): BridgeStep[] {
  const match = row.employerContributionsCents
  const withdrawalTax = row.taxesCents - row.incomeTaxCents
  const steps: BridgeStep[] = [
    {
      key: 'saved',
      label: 'Saved',
      cents: row.preTaxContributionsCents + row.postTaxContributionsCents + match,
      note: match > 0 ? `incl. ${formatCentsCompact(match)} match` : undefined,
    },
    { key: 'unspent', label: 'Unspent income', cents: Math.max(row.leftoverCents, 0) },
    {
      key: 'withdrawn',
      label: 'Withdrawn',
      cents: -row.withdrawalsCents,
      note: withdrawalTax > 0 ? `incl. ${formatCentsCompact(withdrawalTax)} tax` : undefined,
    },
    { key: 'growth', label: 'Growth', cents: row.growthCents },
  ]
  return steps.filter((step) => step.cents !== 0)
}
