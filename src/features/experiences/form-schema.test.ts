import { describe, expect, it } from 'vitest'

import type { Experience } from '@/data'

import {
  experienceFormSchema,
  experienceFormValues,
  seasonFormSchema,
  seasonFormValues,
  type ExperienceFormValues,
} from './form-schema'

const typed: ExperienceFormValues = {
  title: ' Trek ',
  cost: '6,000',
  recurrence: 'once',
  when: 'age',
  seasonId: '',
  startAge: '42',
  endAge: '',
  intensity: '4',
  people: ' Sam ',
  priority: 'must',
  status: 'planned',
  rating: 'none',
}

const stamps = {
  id: '6f1c2b8e-3c4d-4e5f-8a9b-0c1d2e3f4a5b',
  userId: 'local',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

describe('experience form', () => {
  it('turns what was typed into a stored experience', () => {
    expect(experienceFormSchema.parse(typed)).toEqual({
      title: 'Trek',
      costCents: 600_000,
      recurrence: 'once',
      seasonId: null,
      startAge: 42,
      endAge: 42,
      intensity: 4,
      people: 'Sam',
      priority: 'must',
      status: 'planned',
      rating: null,
    })
  })

  it('reads only the fields for when it happens', () => {
    const parse = (fields: Partial<ExperienceFormValues>) =>
      experienceFormSchema.parse({ ...typed, startAge: 'not read', endAge: 'nor this', ...fields })

    expect(parse({ when: 'season', seasonId: 'early30s' })).toMatchObject({
      seasonId: 'early30s',
      startAge: null,
      endAge: null,
    })
    expect(parse({ when: 'someday' })).toMatchObject({
      seasonId: null,
      startAge: null,
      endAge: null,
    })
    expect(
      parse({ when: 'age', recurrence: 'yearly', startAge: '40', endAge: '49' }),
    ).toMatchObject({ startAge: 40, endAge: 49 })
  })

  it('asks for a season, or ages in order', () => {
    const issues = (fields: Partial<ExperienceFormValues>) =>
      experienceFormSchema
        .safeParse({ ...typed, ...fields })
        .error?.issues.map((issue) => [issue.path.join('.'), issue.message])

    expect(issues({ when: 'season' })).toEqual([['seasonId', 'Choose a season']])
    expect(issues({ startAge: '' })).toEqual([['startAge', 'Enter a whole age from 0 to 120']])
    expect(issues({ recurrence: 'yearly', startAge: '49', endAge: '40' })).toEqual([
      ['endAge', 'Start age must be at or before end age'],
    ])
  })

  it('keeps a rating only once done', () => {
    expect(experienceFormSchema.parse({ ...typed, rating: '4' }).rating).toBeNull()
    expect(experienceFormSchema.parse({ ...typed, status: 'done', rating: '4' }).rating).toBe(4)
    expect(experienceFormSchema.parse({ ...typed, status: 'done' }).rating).toBeNull()
  })

  it('starts a new one where it was added', () => {
    expect(experienceFormValues(undefined, { when: 'season', seasonId: 'late30s' })).toMatchObject({
      when: 'season',
      seasonId: 'late30s',
      recurrence: 'once',
      intensity: '2',
      status: 'idea',
    })
    expect(experienceFormValues(undefined)).toMatchObject({ when: 'someday', seasonId: '' })
  })

  it('round-trips a saved experience', () => {
    const saved: Experience = {
      ...stamps,
      title: 'Skiing',
      costCents: 250_050,
      recurrence: 'yearly',
      seasonId: null,
      startAge: 40,
      endAge: 49,
      intensity: 3,
      people: '',
      priority: 'maybe',
      status: 'done',
      rating: 5,
    }
    const { id: _id, userId: _user, createdAt: _created, updatedAt: _updated, ...input } = saved

    expect(experienceFormSchema.parse(experienceFormValues(saved))).toEqual(input)
  })
})

describe('season form', () => {
  it('turns what was typed into a season, and round-trips it', () => {
    const season = seasonFormSchema.parse({ name: ' Early 30s ', startAge: '30', endAge: '34' })

    expect(season).toEqual({ name: 'Early 30s', startAge: 30, endAge: 34 })
    expect(seasonFormSchema.parse(seasonFormValues({ ...stamps, ...season }))).toEqual(season)
  })

  it('needs a name and ages in order', () => {
    const issues = seasonFormSchema
      .safeParse({ name: '', startAge: '34', endAge: '30' })
      .error?.issues.map((issue) => issue.path.join('.'))

    expect(issues).toEqual(['name', 'endAge'])
  })
})
