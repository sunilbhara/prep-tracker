import { render, screen } from '@testing-library/react'
import { ActivityGrid, gridStart } from './Activity'

describe('activity grid', () => {
  it('starts on a Monday, the given number of weeks back', () => {
    expect(gridStart('2026-12-19', 1)).toBe('2026-12-14')
    expect(gridStart('2026-12-19', 2)).toBe('2026-12-07')
  })

  it('counts active days and shows the count per day', () => {
    render(<ActivityGrid days={['2026-12-14', '2026-12-14', '2026-12-16']} today="2026-12-19" weeks={1} />)
    expect(screen.getByRole('img', { name: '2 active days in the last 1 weeks' })).toBeInTheDocument()
    expect(screen.getByTitle('Mon 14 Dec: 2 logged')).toBeInTheDocument()
  })
})
