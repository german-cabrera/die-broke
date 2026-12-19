import { describe, expect, it } from 'vitest'

import { impactOf } from './impact'
import { amount, cash, makePlan } from './test/plan'

describe('impactOf', () => {
  it('costs exactly what you pay when nothing grows', () => {
    const trip = amount(600_000, 31)
    const impact = impactOf(
      makePlan({ accounts: [cash(10_000_000)], experiences: [trip] }),
      trip.id,
    )

    expect(impact).toMatchObject({ paidCents: 600_000, endingCostCents: 600_000 })
    // The balance peaks at 30, before the trip, so the peak doesn't move.
    expect(impact.peakCostCents).toBe(0)
  })

  it('includes the growth the money would have earned', () => {
    // $100,000 at 5% with a $6,000 trip at 30, projected to 31.
    // With it: 30 ends at 10,000,000 - 600,000 + 485,000 = 9,885,000,
    //          31 ends at 9,885,000 + 494,250 = 10,379,250.
    // Without: 10,500,000, then 11,025,000.
    const trip = amount(600_000, 30)
    const plan = makePlan({ endAge: 31, accounts: [cash(10_000_000, 0.05)], experiences: [trip] })
    const impact = impactOf(plan, trip.id)

    expect(impact.withExperience.endingCents).toBe(10_379_250)
    expect(impact.withoutExperience.endingCents).toBe(11_025_000)
    expect(impact.endingCostCents).toBe(645_750)
    expect(impact.paidCents).toBe(600_000)
  })

  it('adds up a recurring experience, counting only years inside the plan', () => {
    // Yearly from 31 to 40, but the plan ends at 32: two years paid.
    const ski = amount(200_000, 31, 40)
    const impact = impactOf(makePlan({ accounts: [cash(5_000_000)], experiences: [ski] }), ski.id)

    expect(impact.paidCents).toBe(400_000)
    expect(impact.endingCostCents).toBe(400_000)
  })

  it('leaves the other experiences in both runs', () => {
    const trip = amount(600_000, 31)
    const other = amount(100_000, 30)
    const impact = impactOf(
      makePlan({ accounts: [cash(10_000_000)], experiences: [trip, other] }),
      trip.id,
    )

    expect(impact.withoutExperience.endingCents).toBe(9_900_000)
    expect(impact.withExperience.endingCents).toBe(9_300_000)
  })

  it('rejects an id that is not in the plan', () => {
    expect(() => impactOf(makePlan(), 'missing')).toThrow('No experience with id missing')
  })
})
