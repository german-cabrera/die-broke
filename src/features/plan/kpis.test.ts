import { describe, expect, it } from 'vitest'

import { runProjection, type Plan } from '@/engine'

import { describeChanges, formatKpiAmount, kpiChange, planKpis, type Kpi } from './kpis'

const todays = (cents: number) => cents
const cash = (balanceCents: number) => ({
  id: 'cash',
  type: 'cash' as const,
  balanceCents,
  expectedReturn: 0,
})
const salary = { id: 'salary', yearlyCents: 50_000_00, startAge: 40, endAge: 44, raiseRate: null }

function kpisFor(overrides: Partial<Plan> = {}, spendableCents: number | null = 0) {
  const plan: Plan = {
    startAge: 40,
    endAge: 50,
    retirementAge: 45,
    retirementSpendingCents: 0,
    floorCents: 0,
    targetEndingCents: 0,
    taxRate: 0,
    inflationRate: 0,
    accounts: [cash(100_000_00)],
    contributions: [],
    incomes: [salary],
    spending: [],
    experiences: [],
    ...overrides,
  }
  const projection = runProjection(plan)
  return {
    plan,
    projection,
    kpis: planKpis({
      plan,
      projection,
      todayCents: projection.rows[0].startCents,
      spendableCents,
      shownAt: todays,
    }),
  }
}

const byKey = (kpis: Kpi[], key: Kpi['key']) => kpis.find((k) => k.key === key)

describe('planKpis', () => {
  it('shows today, what you retire on, the peak, the end and what you could spend', () => {
    const { projection, kpis } = kpisFor({}, 5_000_00)
    expect(kpis.map((k) => k.key)).toEqual([
      'today',
      'retirement',
      'peak',
      'runsOut',
      'ending',
      'spendable',
    ])
    expect(byKey(kpis, 'today')?.amount).toBe(100_000_00)
    expect(byKey(kpis, 'retirement')).toMatchObject({
      amount: projection.rows.find((r) => r.age === 44)?.endCents,
      detail: 'Age 45',
    })
    expect(byKey(kpis, 'peak')?.detail).toBe(`At ${projection.summary.peak.age}`)
    expect(byKey(kpis, 'runsOut')).toMatchObject({ text: 'Never', warning: false })
    expect(byKey(kpis, 'ending')).toMatchObject({ label: 'Left at 50', detail: 'Target $0' })
    expect(byKey(kpis, 'spendable')).toMatchObject({ amount: 5_000_00, per: 'year' })
  })

  it('leaves out retirement once you are retired', () => {
    expect(byKey(kpisFor({ retirementAge: 40 }).kpis, 'retirement')).toBeUndefined()
  })

  it('warns when the money runs out or spending must be cut', () => {
    const { kpis } = kpisFor(
      {
        accounts: [cash(1_000_00)],
        incomes: [],
        retirementAge: 40,
        retirementSpendingCents: 2_000_00,
      },
      -100,
    )
    expect(byKey(kpis, 'runsOut')).toMatchObject({ text: 'At 40', warning: true })
    expect(byKey(kpis, 'spendable')).toMatchObject({ warning: true })
  })

  it('shows spendable in words when there is no number', () => {
    expect(byKey(kpisFor({}, null).kpis, 'spendable')).toMatchObject({ amount: null, text: '–' })
    expect(byKey(kpisFor({}, Infinity).kpis, 'spendable')).toMatchObject({
      amount: null,
      text: 'No limit',
    })
  })
})

describe('formatKpiAmount', () => {
  it('formats balances, yearly and monthly amounts', () => {
    expect(formatKpiAmount(1_528_367_00, null)).toBe('$1.53M')
    expect(formatKpiAmount(902_516, 'year')).toBe('+$9,025/yr')
    expect(formatKpiAmount(-500_000, 'year')).toBe('−$5,000/yr')
    expect(formatKpiAmount(672_500, 'month')).toBe('$6,725/mo')
  })
})

describe('kpiChange', () => {
  const peak = (amount: number, detail = 'At 55'): Kpi => ({
    key: 'peak',
    label: 'Peak',
    amount,
    text: '',
    detail,
    warning: false,
    per: null,
  })
  const runsOut = (text: string): Kpi => ({ ...peak(0), key: 'runsOut', amount: null, text })

  it('reports how far an amount moved, and what an age was', () => {
    expect(kpiChange(peak(300), peak(100))).toEqual({ delta: 200, was: null })
    expect(kpiChange(peak(100, 'At 60'), peak(100))).toEqual({ delta: null, was: 'At 55' })
    expect(kpiChange(runsOut('At 70'), runsOut('Never'))).toEqual({ delta: null, was: 'Never' })
  })

  it('reports nothing when nothing moved', () => {
    expect(kpiChange(peak(100), peak(100))).toBeNull()
    expect(kpiChange(peak(100), undefined)).toBeNull()
  })

  it('describes the changes in words', () => {
    expect(
      describeChanges([peak(300_000_00), runsOut('At 70')], [peak(100_000_00), runsOut('Never')]),
    ).toBe('Peak $300K, up $200K. Peak At 70, was Never.')
  })
})
