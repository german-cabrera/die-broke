import type { TaxTreatment } from '@/engine'

/**
 * The three ways money is taxed, in the order they stack on the chart
 * (bottom first) and are listed in legends. Each keeps its color wherever
 * it appears, so a group that's empty never repaints the others.
 */
export const taxGroups = [
  { key: 'taxable', label: 'Cash & brokerage', color: 'var(--viz-taxable)' },
  { key: 'preTax', label: 'Pre-tax (401k)', color: 'var(--viz-pretax)' },
  { key: 'roth', label: 'Roth', color: 'var(--viz-roth)' },
] as const satisfies readonly { key: TaxTreatment; label: string; color: string }[]

export type TaxGroup = (typeof taxGroups)[number]
