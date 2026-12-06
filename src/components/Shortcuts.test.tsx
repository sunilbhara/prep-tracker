import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { Shortcuts } from './Shortcuts'

function Where() {
  return <p data-testid="path">{useLocation().pathname}</p>
}

function setup() {
  const el = (
    <>
      <Shortcuts />
      <Where />
      <input aria-label="Field" />
    </>
  )
  const router = createMemoryRouter([{ path: '*', element: el }], { initialEntries: ['/'] })
  render(<RouterProvider router={router} />)
  return userEvent.setup()
}

describe('Shortcuts', () => {
  it('goes to a screen with g then a letter', async () => {
    const user = setup()
    await user.keyboard('gp')
    expect(screen.getByTestId('path')).toHaveTextContent('/problems')
    await user.keyboard('gg')
    expect(screen.getByTestId('path')).toHaveTextContent('/progress')
  })

  it('ignores keys typed into a field', async () => {
    const user = setup()
    await user.click(screen.getByLabelText('Field'))
    await user.keyboard('gp')
    expect(screen.getByTestId('path')).toHaveTextContent('/')
  })

  it('opens and closes the help dialog with ? and Esc', async () => {
    const user = setup()
    await user.keyboard('?')
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
    await user.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
