import { describe, expect, it } from 'vitest'

import { runProjection, type Plan } from '@/engine'

import { leverInsight, monthly, nearbyAges, planLevers, retiringAt } from './levers'

// $120,000 in cash earning nothing, ages 30 to 39. A $60,000 salary saves
// $24,000 a year into the cash until retiring, and retirement spends $24,000
// a year ($2,000 a month). Retiring at a, you start retirement with
// $120,000 + $24,000 × (a − 30) for the 40 − a years left:
//   at 31: $144,000 / 9 = $16,000 a year ($1,333 a month)
//   at 32: $168,000 / 8 = $21,000 ($1,750)
//   at 33: $192,000 / 7 = $27,428.57 ($2,285.71), the first that covers $24,000
//   at 34: $216,000 / 6 = $36,000 ($3,000)
//   at 35: $240,000 / 5 = $48,000 ($4,000)
function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    startAge: 30,
    endAge: 39,
    retirementAge: 33,
    retirementSpendingCents: 24_000_00,
    floorCents: 0,
    targetEndingCents: 0,
    taxRate: 0,
    inflationRate: 0,
    accounts: [{ id: 'cash', type: 'cash', balanceCents: 120_000_00, expectedReturn: 0 }],
    contributions: [
      {
        id: 'save',
        accountId: 'cash',
        kind: 'fixed',
        yearlyCents: 24_000_00,
        startAge: 30,
        endAge: null,
      },
    ],
    incomes: [{ id: 'pay', yearlyCents: 60_000_00, startAge: 30, endAge: null, raiseRate: null }],
    spending: [],
    experiences: [],
    ...overrides,
  }
}

function leversFor(overrides: Partial<Plan> = {}) {
  const p = plan(overrides)
  const levers = planLevers(p, runProjection(p))
  if (!levers) throw new Error('expected levers')
  return levers
}

describe('planLevers', () => {
  it('shows what you could spend at your retirement age and two either side', () => {
    const { ages } = leversFor()

    expect(ages).toEqual([
      { age: 31, couldSpendCents: 16_000_00 },
      { age: 32, couldSpendCents: 21_000_00 },
      { age: 33, couldSpendCents: 2_742_857 },
      { age: 34, couldSpendCents: 36_000_00 },
      { age: 35, couldSpendCents: 48_000_00 },
    ])
  })

  it('finds the earliest you could retire on what you plan to spend', () => {
    const [planned] = leversFor({ retirementAge: 35 }).levers

    expect(planned).toMatchObject({ key: 'planned', couldSpendCents: 48_000_00, earliestAge: 33 })
  })

  it('measures a blank retirement spending by what you lived on before', () => {
    // $60,000 of pay less $24,000 saved: $36,000 a year, first covered at 34.
    const levers = leversFor({ retirementSpendingCents: null })

    expect(levers.plannedCents).toBe(36_000_00)
    expect(levers.levers[0].earliestAge).toBe(34)
  })

  it('moves with returns', () => {
    const growing = plan({
      endAge: 80,
      retirementAge: 50,
      accounts: [{ id: 'cash', type: 'cash', balanceCents: 120_000_00, expectedReturn: 0.06 }],
    })
    const levers = planLevers(growing, runProjection(growing))
    const byKey = Object.fromEntries(levers?.levers.map((l) => [l.key, l]) ?? [])
    const spend = (key: string) => byKey[key].couldSpendCents ?? 0
    const earliest = (key: string) => byKey[key].earliestAge ?? 0

    expect(byKey.planned.detail).toBe('6% returns')
    expect(byKey.lowerReturns.detail).toBe('5% a year')
    expect(spend('lowerReturns')).toBeLessThan(spend('planned'))
    expect(spend('higherReturns')).toBeGreaterThan(spend('planned'))
    expect(earliest('lowerReturns')).toBeGreaterThan(earliest('planned'))
    expect(earliest('higherReturns')).toBeLessThan(earliest('planned'))
  })

  it('saves $100 a month more when savings are a fixed amount', () => {
    // $25,200 a year: (120,000 + 3 × 25,200) / 7 = $27,942.85 at 33.
    const saving = leversFor().levers.find((l) => l.key === 'saveMore')

    expect(saving).toMatchObject({ detail: '$100 more a month', couldSpendCents: 2_794_285 })
  })

  it('saves a point more of your pay when savings are a share of it', () => {
    const share = leversFor({
      contributions: [
        {
          id: 'share',
          accountId: 'cash',
          kind: 'percentOfIncome',
          incomeId: 'pay',
          percent: 0.4,
          employerPercent: 0,
        },
      ],
    })
    // 41% of $60,000 is $24,600 a year: (120,000 + 3 × 24,600) / 7 at 33.
    const saving = share.levers.find((l) => l.key === 'saveMore')

    expect(saving).toMatchObject({ detail: '1% more of your pay', couldSpendCents: 2_768_571 })
  })

  it('has no savings lever when nothing is being saved', () => {
    const keys = leversFor({ contributions: [] }).levers.map((l) => l.key)

    expect(keys).toEqual(['planned', 'lowerReturns', 'higherReturns'])
  })

  it('is null once retired, or when the plan ends before retirement', () => {
    const retired = plan({ retirementAge: 30 })
    const never = plan({ retirementAge: 40 })

    expect(planLevers(retired, runProjection(retired))).toBeNull()
    expect(planLevers(never, runProjection(never))).toBeNull()
  })
})

describe('nearbyAges', () => {
  it('centres on your retirement age', () => {
    expect(nearbyAges(30, 90, 60)).toEqual([58, 59, 60, 61, 62])
  })

  it('stays within the plan', () => {
    expect(nearbyAges(30, 90, 31)).toEqual([30, 31, 32, 33, 34])
    expect(nearbyAges(30, 90, 90)).toEqual([86, 87, 88, 89, 90])
    expect(nearbyAges(30, 32, 31)).toEqual([30, 31, 32])
  })
})

describe('leverInsight', () => {
  it('names the earliest age when it is yours', () => {
    expect(leverInsight(leversFor())).toEqual([
      '33 is the earliest you could retire on what you plan to spend: a year sooner, you could spend $1,750 a month.',
      'Each year you work past 33 adds about $714 a month to what you could spend.',
    ])
  })

  it('says how much sooner you could retire, or how much more you could spend', () => {
    expect(leverInsight(leversFor({ retirementAge: 35 }))[0]).toBe(
      'You could retire at 33 on what you plan to spend, 2 years sooner, or retire at 35 and spend $2,000 more a month.',
    )
  })

  it('says how much later you would need to retire', () => {
    expect(leverInsight(leversFor({ retirementAge: 31 }))[0]).toBe(
      "To spend what you plan, you'd retire at 33, 2 years later. Retiring at 31, you could spend $1,333 a month.",
    )
  })

  it('says when no age is enough', () => {
    expect(leverInsight(leversFor({ retirementSpendingCents: 400_000_00 }))[0]).toBe(
      'No retirement age before 40 covers the $33.3K a month you plan to spend.',
    )
  })
})

describe('helpers', () => {
  it('rounds a month down, like the banner', () => {
    expect(monthly(2_742_857)).toBe(228_571)
  })

  it('says now for this year', () => {
    expect(retiringAt(30, 30)).toBe('now')
    expect(retiringAt(33, 30)).toBe('at 33')
  })
})
