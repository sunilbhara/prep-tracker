import { formatDay, intervalLabel, planPosition } from './plan'

describe('planPosition', () => {
  it('maps plan start to W1 Day 1', () => expect(planPosition('2026-12-07')).toEqual({ week: 1, day: 1 }))
  it('Tue 8 Dec is W1 Day 2', () => expect(planPosition('2026-12-08')).toEqual({ week: 1, day: 2 }))
  it('Mon 14 Dec is W2 Day 1', () => expect(planPosition('2026-12-14')).toEqual({ week: 2, day: 1 }))
  it('crosses the year: Sun 3 Jan is W4 Day 7', () => expect(planPosition('2027-01-03')).toEqual({ week: 4, day: 7 }))
  it('last day Sun 28 Mar is W16 Day 7', () => expect(planPosition('2027-03-28')).toEqual({ week: 16, day: 7 }))
})

it('formats dates', () => expect(formatDay('2026-12-08')).toBe('Tue 8 Dec'))
it('labels intervals', () => {
  expect(intervalLabel(0)).toBe('1d')
  expect(intervalLabel(3)).toBe('21d')
  expect(intervalLabel(4)).toBe('Mastered')
})

import { sheetOrder } from './data'

describe('sheetOrder', () => {
  const row = (step: number, source_key: string, planned_week: number | null = null, plan_order: number | null = null) =>
    ({ step, source_key, planned_week, plan_order })
  it('orders by step, then sheet question number, then plan order', () => {
    const rows = [row(3, 'plan:w1:2', 1, 2), row(3, 'a2z:q12'), row(2, 'a2z:sorting:x'), row(3, 'a2z:q4'), row(3, 'plan:w1:1', 1, 1)]
    expect([...rows].sort((a, b) => sheetOrder(a) - sheetOrder(b)).map((r) => r.source_key)).toEqual([
      'a2z:sorting:x', 'a2z:q4', 'a2z:q12', 'plan:w1:1', 'plan:w1:2',
    ])
  })
})
