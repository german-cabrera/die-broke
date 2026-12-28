import type { Plan } from '@/engine'

import { RETIRED_YEARS_SHOWN } from './climb'

/** The fewest and most years the table shows before you ask for all of them. */
export const FEWEST_SHOWN = 10
export const MOST_SHOWN = 20
/** Hiding fewer years than this saves too little to be worth a click. */
const LEAST_HIDDEN = 4

/**
 * How many years the table shows at first: the ones the climb shows, from
 * today through your first few retired years, but no fewer than 10 and no
 * more than 20, and every year when only a few would be left out.
 */
export function yearsShown(
  yearCount: number,
  { startAge, retirementAge, endAge }: Pick<Plan, 'startAge' | 'retirementAge' | 'endAge'>,
): number {
  const lastAge = Math.min(endAge, retirementAge + RETIRED_YEARS_SHOWN - 1)
  const shown = Math.min(Math.max(lastAge - startAge + 1, FEWEST_SHOWN), MOST_SHOWN)
  return yearCount - shown < LEAST_HIDDEN ? yearCount : shown
}

export interface YearGroup<T> {
  key: 'working' | 'retired'
  /** "Working, 26 to 39": every year in the group, shown or not. */
  label: string
  rows: T[]
}

/**
 * The years shown, split into working and retired ones. Each label names all
 * the group's years, so a group cut short still says where it ends.
 */
export function yearGroups<T extends { age: number }>(
  shown: T[],
  { startAge, retirementAge, endAge }: Pick<Plan, 'startAge' | 'retirementAge' | 'endAge'>,
): YearGroup<T>[] {
  const groups: YearGroup<T>[] = [
    {
      key: 'working',
      label: `Working, ${startAge} to ${Math.min(retirementAge, endAge + 1) - 1}`,
      rows: shown.filter((row) => row.age < retirementAge),
    },
    {
      key: 'retired',
      label: `Retired, ${Math.max(retirementAge, startAge)} to ${endAge}`,
      rows: shown.filter((row) => row.age >= retirementAge),
    },
  ]
  return groups.filter((group) => group.rows.length > 0)
}
