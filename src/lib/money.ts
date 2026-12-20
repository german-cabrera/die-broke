/** Money is stored as integer cents (see README, "Architecture rules"). */
export type Cents = number

/**
 * Parses what a user typed, like "1,250.50" or "$80", into cents.
 * Returns null unless it's a non-negative amount with at most 2 decimals.
 */
export function parseDollars(input: string): Cents | null {
  const cleaned = input.trim().replace(/[$,]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const [whole, fraction = ''] = cleaned.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

const wholeDollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
const withCents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** Formats cents as US dollars: 450000 -> "$4,500", 8050 -> "$80.50". */
export function formatCents(cents: Cents): string {
  return cents % 100 === 0 ? wholeDollars.format(cents / 100) : withCents.format(cents / 100)
}

/** Cents as plain text for an input to edit: 450000 -> "4500", 8050 -> "80.50". */
export function centsToInput(cents: Cents): string {
  const fraction = cents % 100
  return fraction === 0
    ? String(cents / 100)
    : `${(cents - fraction) / 100}.${String(fraction).padStart(2, '0')}`
}
