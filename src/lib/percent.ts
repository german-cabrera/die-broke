/**
 * Parses a percent a user typed, like "5", "4.5%" or "-1", into a fraction:
 * "5" -> 0.05. Returns null unless it's a number with at most 2 decimals.
 */
export function parsePercent(input: string): number | null {
  const cleaned = input.trim().replace(/%$/, '').trim()
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null
  return Number(cleaned) / 100
}

/** A fraction as percent text for an input to edit: 0.055 -> "5.5". */
export function fractionToInput(fraction: number): string {
  return String(Number((fraction * 100).toFixed(2)))
}
