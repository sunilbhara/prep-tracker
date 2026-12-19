import { render, screen } from '@testing-library/react'
import { ActivityGrid, describe as summary, gridStart, streaks } from './Activity'

describe('activity grid', () => {
  it('starts on a Monday, the given number of weeks back', () => {
    expect(gridStart('2026-12-19', 1)).toBe('2026-12-14')
    expect(gridStart('2026-12-19', 2)).toBe('2026-12-07')
  })

  it('summarises a day in short form', () => {
    expect(summary({ new: 2, revision: 1, prep: 1 })).toBe('2 new, 1 revision, 1 prep')
    expect(summary(undefined)).toBe('Nothing logged')
  })

  it('counts the current and best streak', () => {
    const days = new Set(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-18', '2026-12-19'])
    expect(streaks(days, '2026-12-20')).toEqual({ current: 2, best: 3 })
  })

  it('shows what was logged on each day', () => {
    render(
      <ActivityGrid
        entries={[
          { day: '2026-12-14', kind: 'new' },
          { day: '2026-12-14', kind: 'revision' },
          { day: '2026-12-16', kind: 'prep' },
        ]}
        today="2026-12-19"
        weeks={1}
      />,
    )
    expect(screen.getByRole('img', { name: '2 active days in the last 1 weeks' })).toBeInTheDocument()
    expect(screen.getByTitle('Mon 14 Dec: 1 new, 1 revision')).toBeInTheDocument()
  })
})
