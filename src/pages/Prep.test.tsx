import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PREP } from '../test/fixtures'
import { renderWithQuery } from '../test/render'
import { PrepView } from './Prep'

function setup(today = '2026-12-15') {
  const user = userEvent.setup()
  const onToggle = vi.fn()
  const onSave = vi.fn().mockResolvedValue(undefined)
  renderWithQuery(<PrepView items={PREP} today={today} onToggle={onToggle} onSave={onSave} />)
  return { user, onToggle, onSave }
}

describe('Prep', () => {
  it('groups items by track in plan order with done counts', () => {
    setup()
    const cs = screen.getByRole('region', { name: 'CS' })
    expect(within(cs).getByText('1/3')).toBeInTheDocument()
    expect(within(cs).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('OOP in C#'),
      expect.stringContaining('SOLID principles'),
      expect.stringContaining('DBMS + SQL'),
    ])
    expect(screen.getByRole('region', { name: 'Behavioral' })).toBeInTheDocument()
  })

  it('marks last week\'s unfinished item as behind and this week\'s as this week', () => {
    setup('2026-12-15') // W2
    const solid = screen.getByText('SOLID principles').closest('li')!
    expect(within(solid).getByText(/behind/)).toHaveClass('font-sans')
    const dbms = screen.getByText('DBMS + SQL').closest('li')!
    expect(within(dbms).getByText(/this week/)).toBeInTheDocument()
  })

  it('toggles done with the checkbox and with x', async () => {
    const { user, onToggle } = setup()
    await user.click(screen.getByRole('button', { name: 'Mark done: SOLID principles' }))
    expect(onToggle).toHaveBeenCalledWith(PREP[1].id, true)
    await user.keyboard('x') // cursor on first row, which is done
    expect(onToggle).toHaveBeenLastCalledWith(PREP[0].id, false)
  })

  it('filters by status', async () => {
    const { user } = setup()
    await user.selectOptions(screen.getByLabelText('Status'), 'done')
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  it('edits a STAR story field and keeps the others', async () => {
    const { user, onSave } = setup()
    await user.click(screen.getByText('Story: hardest bug you fixed'))
    const panel = screen.getByRole('complementary', { name: 'Prep item details' })
    expect(within(panel).getByLabelText(/Situation/)).toHaveValue('Prod outage')
    await user.type(within(panel).getByLabelText(/Action/), 'Bisected the release')
    await user.tab()
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(PREP[3].id, { body: { situation: 'Prod outage', action: 'Bisected the release' } }),
    )
  })

  it('shows no STAR editor for non-behavioral items', async () => {
    const { user } = setup()
    await user.click(screen.getByText('SOLID principles'))
    expect(screen.queryByRole('region', { name: 'STAR story' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Notes')).toBeInTheDocument()
  })

  it('saves confidence right away', async () => {
    const { user, onSave } = setup()
    await user.click(screen.getByText('SOLID principles'))
    await user.selectOptions(screen.getByLabelText('Confidence'), '2')
    expect(onSave).toHaveBeenCalledWith(PREP[1].id, { confidence: 2 })
  })
})
