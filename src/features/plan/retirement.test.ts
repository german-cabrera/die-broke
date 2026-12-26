import { describe, expect, it } from 'vitest'

import type { Account, Contribution, Income } from '@/data'

import { stopsAtRetirement } from './retirement'

const stamps = {
  userId: 'local',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}
const account = (id: string, name: string): Account => ({
  ...stamps,
  id,
  name,
  type: '401k',
  balanceCents: 0,
  expectedReturn: 0.07,
})
const income = (id: string, endAge: number | null): Income => ({
  ...stamps,
  id,
  name: id,
  yearlyCents: 1,
  startAge: 35,
  endAge,
  raiseRate: null,
})

describe('stopsAtRetirement', () => {
  it('lists incomes that end at retirement and the savings that go with them', () => {
    const accounts = [account('k', '401(k)'), account('r', 'Roth'), account('b', 'Brokerage')]
    const incomes = [income('Salary', null), income('Pension', 90)]
    const contributions: Contribution[] = [
      // From the salary: stops with it.
      {
        ...stamps,
        id: 'c1',
        accountId: 'k',
        kind: 'percentOfIncome',
        incomeId: 'Salary',
        percent: 0.1,
        employerPercent: 0.04,
      },
      // Fixed until retirement: stops.
      {
        ...stamps,
        id: 'c2',
        accountId: 'r',
        kind: 'fixed',
        yearlyCents: 1,
        startAge: 35,
        endAge: null,
      },
      // A second one into the same 401(k): listed once.
      {
        ...stamps,
        id: 'c3',
        accountId: 'k',
        kind: 'fixed',
        yearlyCents: 1,
        startAge: 35,
        endAge: null,
      },
      // Fixed with its own end age, and a share of the pension: neither stops.
      {
        ...stamps,
        id: 'c4',
        accountId: 'b',
        kind: 'fixed',
        yearlyCents: 1,
        startAge: 35,
        endAge: 70,
      },
      {
        ...stamps,
        id: 'c5',
        accountId: 'b',
        kind: 'percentOfIncome',
        incomeId: 'Pension',
        percent: 0.1,
        employerPercent: 0,
      },
    ]

    expect(stopsAtRetirement(incomes, contributions, accounts)).toEqual([
      'Salary',
      '401(k) savings',
      'Roth savings',
    ])
  })

  it('is empty when nothing is set to stop', () => {
    expect(stopsAtRetirement([income('Pension', 90)], [], [])).toEqual([])
  })
})
