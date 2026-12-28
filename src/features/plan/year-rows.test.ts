import { describe, expect, it } from 'vitest'

import { FEWEST_SHOWN, MOST_SHOWN, yearGroups, yearsShown } from './year-rows'

const rows = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ age: from + i }))

describe('yearsShown', () => {
  it('shows the years the climb shows: today through the first three retired years', () => {
    // 26 to 42: retiring at 40, then 40, 41 and 42.
    expect(yearsShown(65, { startAge: 26, retirementAge: 40, endAge: 90 })).toBe(17)
  })

  it('shows at least 10 years when retirement is close or past', () => {
    expect(yearsShown(65, { startAge: 26, retirementAge: 28, endAge: 90 })).toBe(FEWEST_SHOWN)
    expect(yearsShown(26, { startAge: 65, retirementAge: 60, endAge: 90 })).toBe(FEWEST_SHOWN)
  })

  it('shows at most 20 years when retirement is far off', () => {
    expect(yearsShown(65, { startAge: 26, retirementAge: 67, endAge: 90 })).toBe(MOST_SHOWN)
  })

  it('shows every year when only a few would be left out', () => {
    // 17 of 20 would hide only 3.
    expect(yearsShown(20, { startAge: 26, retirementAge: 40, endAge: 45 })).toBe(20)
    // 17 of 21 hides 4: worth a click.
    expect(yearsShown(21, { startAge: 26, retirementAge: 40, endAge: 46 })).toBe(17)
  })

  it('never shows more years than there are', () => {
    expect(yearsShown(5, { startAge: 26, retirementAge: 40, endAge: 30 })).toBe(5)
  })
})

describe('yearGroups', () => {
  const plan = { startAge: 26, retirementAge: 40, endAge: 90 }

  it('splits the years at retirement, each label naming all of its years', () => {
    const groups = yearGroups(rows(26, 42), plan)
    expect(groups.map((g) => [g.key, g.label, g.rows.length])).toEqual([
      ['working', 'Working, 26 to 39', 14],
      ['retired', 'Retired, 40 to 90', 3],
    ])
    expect(groups[1].rows[0].age).toBe(40)
  })

  it('leaves out a group with no years shown', () => {
    expect(yearGroups(rows(26, 35), plan).map((g) => g.key)).toEqual(['working'])
  })

  it('has only retired years when you retired before today', () => {
    const groups = yearGroups(rows(65, 90), { startAge: 65, retirementAge: 60, endAge: 90 })
    expect(groups.map((g) => g.label)).toEqual(['Retired, 65 to 90'])
  })

  it('has only working years when you retire after the plan ends', () => {
    const groups = yearGroups(rows(26, 90), { startAge: 26, retirementAge: 95, endAge: 90 })
    expect(groups.map((g) => g.label)).toEqual(['Working, 26 to 90'])
  })
})
