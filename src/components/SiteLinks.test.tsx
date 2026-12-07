import { render, screen } from '@testing-library/react'
import { SiteLinks } from './SiteLinks'

describe('SiteLinks', () => {
  it('shows an icon link for each site that has the problem', () => {
    render(<SiteLinks links={{ leetcode_url: 'https://leetcode.com/problems/two-sum/', gfg_url: null, tuf_url: 'https://takeuforward.org/x' }} />)
    expect(screen.getByRole('link', { name: 'Open on LeetCode' })).toHaveAttribute('href', 'https://leetcode.com/problems/two-sum/')
    expect(screen.getByRole('link', { name: 'Open on takeUforward' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Open on GeeksforGeeks' })).not.toBeInTheDocument()
    expect(screen.queryByText('LeetCode')).not.toBeInTheDocument()
  })

  it('renders nothing without links', () => {
    const { container } = render(<SiteLinks links={{}} />)
    expect(container).toBeEmptyDOMElement()
  })
})
