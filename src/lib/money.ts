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

const compactDollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
})
// Millions get a second decimal, so $1.41M and $1.46M don't both read $1.4M or $1.5M.
const compactMillions = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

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

/** Rounds cents to whole dollars: 28012950 -> "$280,130". */
export function formatDollars(cents: Cents): string {
  // `|| 0` turns -0 into 0, so a tiny negative amount doesn't show as "-$0".
  return wholeDollars.format(Math.round(cents / 100) || 0)
}

/**
 * Short dollars for headline numbers and chart labels: in full under
 * $10,000, compact above it: 945000 -> "$9,450", 4562000 -> "$45.6K",
 * 140652300 -> "$1.41M".
 * `always` makes small amounts compact too, so an axis uses one style.
 */
export function formatCentsCompact(cents: Cents, { always = false } = {}): string {
  const dollars = Math.round(cents / 100) || 0
  if (Math.abs(dollars) >= 1_000_000) return compactMillions.format(dollars)
  return always || Math.abs(dollars) >= 10_000
    ? compactDollars.format(dollars)
    : wholeDollars.format(dollars)
}
