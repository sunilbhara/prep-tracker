import { render, screen } from '@testing-library/react'
import { Bar, Ticker } from './Stats'

function prefersReducedMotion(on: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: on && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    onchange: null,
    dispatchEvent: vi.fn(),
  }))
}

// Framer reads the media query once per module, so this file only covers the reduced case.
describe('reduced motion', () => {
  afterEach(() => vi.restoreAllMocks())

  it('counters show the final number at once when motion is reduced', () => {
    prefersReducedMotion(true)
    render(<Ticker value={42} />)
    expect(screen.getByText('42')).toBeInTheDocument()
  })

  it('bars render full width at once when motion is reduced', () => {
    prefersReducedMotion(true)
    render(<Bar done={3} total={4} label="three quarters" />)
    const fill = screen.getByRole('img', { name: 'three quarters' }).firstElementChild as HTMLElement
    expect(fill.style.width).toBe('75%')
  })
})
