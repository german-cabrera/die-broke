import { describe, expect, it } from 'vitest'

import { seasonName, suggestSeasons } from './seasons'

const spans = (currentAge: number, endAge: number) =>
  suggestSeasons(currentAge, endAge).map((s) => `${s.name} ${s.startAge}-${s.endAge}`)

describe('suggestSeasons', () => {
  it('cuts 5 years at a time until 50, then a decade at a time', () => {
    expect(spans(47, 85)).toEqual([
      'Late 40s 47-49',
      '50s 50-59',
      '60s 60-69',
      '70s 70-79',
      '80s 80-85',
    ])
  })

  it('joins a first season shorter than 3 years to the next one', () => {
    expect(spans(23, 95)).toEqual([
      '20s 23-29',
      'Early 30s 30-34',
      'Late 30s 35-39',
      'Early 40s 40-44',
      'Late 40s 45-49',
      '50s 50-59',
      '60s 60-69',
      '70s 70-79',
      '80s 80-89',
      '90s 90-95',
    ])
    expect(spans(28, 40)[0]).toBe('Late 20s and early 30s 28-34')
  })

  it('joins a last season shorter than 3 years to the one before', () => {
    expect(spans(57, 60)).toEqual(['Late 50s and early 60s 57-60'])
    expect(spans(70, 90).at(-1)).toBe('80s and early 90s 80-90')
  })

  it('keeps a short plan as one season, and has none when the plan has ended', () => {
    expect(spans(88, 89)).toEqual(['Late 80s 88-89'])
    expect(spans(91, 90)).toEqual([])
  })
})

describe('seasonName', () => {
  it('names the teens, and uses ages before 13', () => {
    expect(seasonName(15, 19)).toBe('Late teens')
    expect(seasonName(8, 12)).toBe('Ages 8 to 12')
  })
})
