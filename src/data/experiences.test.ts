import { describe, expect, it } from 'vitest'

import { experienceYears } from './experiences'

const seasons = [
  { id: 'early30s', startAge: 30, endAge: 34 },
  { id: 'late20s', startAge: 26, endAge: 29 },
]
const once = {
  recurrence: 'once',
  seasonId: null,
  startAge: null,
  endAge: null,
  status: 'planned',
} as const

describe('experienceYears', () => {
  it('uses its own ages', () => {
    expect(experienceYears({ ...once, startAge: 36, endAge: 36 }, seasons)).toEqual({
      startAge: 36,
      endAge: 36,
    })
    expect(
      experienceYears({ ...once, recurrence: 'yearly', startAge: 40, endAge: 49 }, seasons),
    ).toEqual({ startAge: 40, endAge: 49 })
  })

  it('counts a one-off in the middle year of its season, the earlier of two', () => {
    expect(experienceYears({ ...once, seasonId: 'early30s' }, seasons)).toEqual({
      startAge: 32,
      endAge: 32,
    })
    expect(experienceYears({ ...once, seasonId: 'late20s' }, seasons)).toEqual({
      startAge: 27,
      endAge: 27,
    })
  })

  it('counts a yearly one in every year of its season', () => {
    expect(
      experienceYears({ ...once, recurrence: 'yearly', seasonId: 'early30s' }, seasons),
    ).toEqual({ startAge: 30, endAge: 34 })
  })

  it('leaves out someday, done, and a season that no longer exists', () => {
    expect(experienceYears(once, seasons)).toBeNull()
    expect(
      experienceYears({ ...once, startAge: 36, endAge: 36, status: 'done' }, seasons),
    ).toBeNull()
    expect(experienceYears({ ...once, seasonId: 'gone' }, seasons)).toBeNull()
  })
})
