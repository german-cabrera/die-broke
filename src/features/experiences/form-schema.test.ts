import { describe, expect, it } from 'vitest'

import { experienceFormSchema, experienceFormValues } from './form-schema'

describe('experience form', () => {
  it('turns what was typed into a stored experience', () => {
    expect(
      experienceFormSchema.parse({ title: ' Japan ', cost: '6,000', targetAge: '36' }),
    ).toEqual({
      title: 'Japan',
      costCents: 600_000,
      targetAge: 36,
    })
  })

  it('leaves the age empty when none is given', () => {
    expect(
      experienceFormSchema.parse({ title: 'Someday', cost: '0', targetAge: '' }),
    ).toMatchObject({
      targetAge: null,
    })
  })

  it('requires a title', () => {
    const result = experienceFormSchema.safeParse({ title: '  ', cost: '100', targetAge: '' })

    expect(result.error?.issues[0]).toMatchObject({ path: ['title'], message: 'Required' })
  })

  it('round-trips a saved experience', () => {
    const saved = {
      id: '6f1c2b8e-3c4d-4e5f-8a9b-0c1d2e3f4a5b',
      userId: 'local',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      title: 'Japan',
      costCents: 600_050,
      targetAge: null,
    }

    expect(experienceFormSchema.parse(experienceFormValues(saved))).toEqual({
      title: 'Japan',
      costCents: 600_050,
      targetAge: null,
    })
  })
})
