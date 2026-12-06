import { render, screen, within } from '@testing-library/react'
import { Guide } from './Guide'

describe('Guide', () => {
  it('has every section, linked from the contents', () => {
    render(<Guide />)
    const toc = screen.getByRole('navigation', { name: 'On this page' })
    for (const name of ['The daily loop', 'Day by day', 'Sunday review', 'Checkpoint days', 'Applications']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
      expect(within(toc).getByRole('link', { name })).toHaveAttribute('href', expect.stringMatching(/^#/))
    }
  })

  it('states the weekly capacity', () => {
    render(<Guide />)
    const week = screen.getByRole('region', { name: 'Day by day' })
    expect(within(week).getByRole('row', { name: /Sat 6 4/ })).toBeInTheDocument()
  })
})
