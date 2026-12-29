import { describe, expect, it } from 'vitest'

import type { Experience } from '@/data'

import { experienceFormSchema, experienceFormValues } from './form-schema'

const saved: Experience = {
  id: '6f1c2b8e-3c4d-4e5f-8a9b-0c1d2e3f4a5b',
  userId: 'local',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  title: 'Japan',
  costCents: 600_050,
  recurrence: 'once',
  seasonId: null,
  startAge: null,
  endAge: null,
  intensity: 4,
  people: 'Ana',
  priority: 'must',
  status: 'booked',
  rating: null,
}

describe('experience form', () => {
  it('turns what was typed into a new one-off at that age', () => {
    expect(
      experienceFormSchema().parse({ title: ' Japan ', cost: '6,000', targetAge: '36' }),
    ).toEqual({
      title: 'Japan',
      costCents: 600_000,
      recurrence: 'once',
      seasonId: null,
      startAge: 36,
      endAge: 36,
      intensity: 2,
      people: '',
      priority: 'want',
      status: 'planned',
      rating: null,
    })
  })

  it('keeps a new experience without an age for someday, as an idea', () => {
    expect(
      experienceFormSchema().parse({ title: 'Someday', cost: '0', targetAge: '' }),
    ).toMatchObject({ startAge: null, endAge: null, status: 'idea' })
  })

  it('requires a title', () => {
    const result = experienceFormSchema().safeParse({ title: '  ', cost: '100', targetAge: '' })

    expect(result.error?.issues[0]).toMatchObject({ path: ['title'], message: 'Required' })
  })

  it('keeps the fields it does not edit', () => {
    expect(
      experienceFormSchema(saved).parse({ title: 'Japan', cost: '6,000', targetAge: '40' }),
    ).toMatchObject({ intensity: 4, people: 'Ana', priority: 'must', status: 'booked' })
  })

  it('round-trips a saved experience', () => {
    const { id: _id, userId: _user, createdAt: _created, updatedAt: _updated, ...input } = saved

    expect(experienceFormSchema(saved).parse(experienceFormValues(saved))).toEqual(input)
  })
})
