import type { Experience } from '@/data'

export const recurrenceLabels: Record<Experience['recurrence'], string> = {
  once: 'Once',
  yearly: 'Every year',
}

export const priorityLabels: Record<Experience['priority'], string> = {
  must: 'Must',
  want: 'Want',
  maybe: 'Maybe',
}

export const statusLabels: Record<Experience['status'], string> = {
  idea: 'Idea',
  planned: 'Planned',
  booked: 'Booked',
  done: 'Done',
}

/** How physically demanding, by intensity from 1 to 5. */
export const intensityLabels: Record<string, string> = {
  '1': '1, easy',
  '2': '2, light',
  '3': '3, moderate',
  '4': '4, hard',
  '5': '5, extreme',
}

/** Where an experience goes: the form's three choices. */
export type When = 'season' | 'age' | 'someday'

export const whenLabels: Record<When, string> = {
  season: 'In a season',
  age: 'At an age',
  someday: 'Someday',
}
