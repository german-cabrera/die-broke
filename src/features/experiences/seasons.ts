import type { SeasonInput } from '@/data'

/** Seasons are 5 years long before this age, and a decade from it. */
const DECADES_FROM = 50
/** A season shorter than this joins its neighbor. */
const SHORTEST = 3

/**
 * Seasons from your current age through your end age: 5 years at a time,
 * cut at ages ending in 0 and 5, until 50, then a decade at a time. Early
 * adulthood changes fast and later decades change less. The first season
 * runs from your age to the next cut, and the last one ends at your end
 * age; either joins its neighbor if it's shorter than 3 years.
 */
export function suggestSeasons(currentAge: number, endAge: number): SeasonInput[] {
  if (endAge < currentAge) return []
  const spans: [number, number][] = []
  for (let start = currentAge; start <= endAge;) {
    const step = start < DECADES_FROM ? 5 : 10
    const cut = Math.floor(start / step) * step + step
    const end = Math.min(cut - 1, endAge)
    spans.push([start, end])
    start = end + 1
  }
  const length = ([start, end]: [number, number]) => end - start + 1
  if (spans.length > 1 && length(spans[0]) < SHORTEST) {
    const [first, next] = spans.splice(0, 2)
    spans.unshift([first[0], next[1]])
  }
  if (spans.length > 1 && length(spans[spans.length - 1]) < SHORTEST) {
    const [previous, last] = spans.splice(-2, 2)
    spans.push([previous[0], last[1]])
  }
  return spans.map(([startAge, endAge]) => ({
    name: seasonName(startAge, endAge),
    startAge,
    endAge,
  }))
}

/**
 * A season's name from its ages: "Early 30s" (30 to 34), "Late 30s" (35 to
 * 39), "50s" for a whole decade or a mix of both halves, and "Late 20s and
 * early 30s" across decades. Before 13 it's just the ages.
 */
export function seasonName(startAge: number, endAge: number): string {
  if (startAge < 13) return `Ages ${startAge} to ${endAge}`
  const parts: string[] = []
  for (let decade = Math.floor(startAge / 10) * 10; decade <= endAge; decade += 10) {
    const from = Math.max(startAge, decade)
    const to = Math.min(endAge, decade + 9)
    const name = decade === 10 ? 'teens' : `${decade}s`
    const half = to <= decade + 4 ? 'early ' : from >= decade + 5 ? 'late ' : ''
    parts.push(`${half}${name}`)
  }
  const joined = parts.join(' and ')
  return joined.charAt(0).toUpperCase() + joined.slice(1)
}
