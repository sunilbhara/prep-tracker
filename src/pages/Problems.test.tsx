import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ATTEMPTS, PROBLEM_ROWS } from '../test/fixtures'
import { renderWithQuery } from '../test/render'
import { ProblemsView } from './Problems'

function setup(onSaveNote = vi.fn().mockResolvedValue(undefined), onSaveLinks = vi.fn().mockResolvedValue(undefined)) {
  const user = userEvent.setup()
  renderWithQuery(
    <ProblemsView
      problems={PROBLEM_ROWS}
      today="2026-12-08"
      loadAttempts={async (id) => ATTEMPTS[id] ?? []}
      onSaveNote={onSaveNote}
      onSaveLinks={onSaveLinks}
    />,
  )
  return { user, onSaveNote, onSaveLinks }
}

const bodyRows = () => within(screen.getAllByRole('rowgroup')[1]).getAllByRole('row')

describe('Problems', () => {
  it('filters by search', async () => {
    const { user } = setup()
    await user.keyboard('/')
    await user.keyboard('sudoku')
    expect(bodyRows()).toHaveLength(1)
    expect(screen.getByText('Sudoku Solver')).toBeInTheDocument()
  })

  it('filters by topic, then subtopic within it', async () => {
    const { user } = setup()
    await user.selectOptions(screen.getByLabelText('Topic'), 'Recursion')
    expect(bodyRows()).toHaveLength(1)
    const sub = screen.getByLabelText('Subtopic')
    expect(within(sub).getAllByRole('option').map((o) => o.textContent)).toEqual(['All subtopics', 'Hard Recursion'])
    await user.selectOptions(screen.getByLabelText('Topic'), 'Arrays')
    await user.selectOptions(screen.getByLabelText('Subtopic'), 'Array - Medium')
    expect(bodyRows()).toHaveLength(3)
  })

  it('filters overdue revisions', async () => {
    const { user } = setup()
    await user.selectOptions(screen.getByLabelText('Due'), 'overdue')
    expect(bodyRows()).toHaveLength(1)
    expect(screen.getByText('Next Permutation')).toBeInTheDocument()
  })

  it('opens the side panel with attempt history', async () => {
    const { user } = setup()
    await user.click(screen.getByText('Next Permutation'))
    const panel = screen.getByRole('complementary', { name: 'Problem details' })
    await waitFor(() => expect(within(panel).getAllByText('Struggled')).toHaveLength(2))
    expect(within(panel).getByText('30 Nov')).toBeInTheDocument()
  })

  it('says so when a done problem has no logged attempts', async () => {
    const { user } = setup()
    await user.click(screen.getByText('2Sum Problem'))
    expect(await screen.findByText(/Solved before Cadence/)).toBeInTheDocument()
  })

  it('opens current row with Enter after j', async () => {
    const { user } = setup()
    await user.keyboard('j{Enter}')
    const panel = screen.getByRole('complementary', { name: 'Problem details' })
    expect(within(panel).getByRole('heading', { name: /Kadane/ })).toBeInTheDocument()
  })

  it('saves an edited note on blur, and not when unchanged', async () => {
    const { user, onSaveNote } = setup()
    await user.click(screen.getByText('Next Permutation'))
    const note = screen.getByLabelText('Note')
    await user.click(note)
    await user.tab()
    expect(onSaveNote).not.toHaveBeenCalled()
    await user.click(note)
    await user.type(note, ' Then reverse the suffix.')
    await user.tab()
    expect(onSaveNote).toHaveBeenCalledWith(PROBLEM_ROWS[2].id, 'Find first dip from right. Then reverse the suffix.')
    expect(await screen.findByText('Saved')).toBeInTheDocument()
  })

  it('saves a note with the Save button, which is off until the note changes', async () => {
    const { user, onSaveNote } = setup()
    await user.click(screen.getByText('Sudoku Solver'))
    const save = screen.getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    await user.type(screen.getByLabelText('Note'), 'Backtrack per cell')
    await user.click(save)
    expect(onSaveNote).toHaveBeenCalledTimes(1)
    expect(onSaveNote).toHaveBeenCalledWith(PROBLEM_ROWS.find((p) => p.title === 'Sudoku Solver')!.id, 'Backtrack per cell')
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(save).toBeDisabled()
  })

  it('says so when a note does not save', async () => {
    const { user } = setup(vi.fn().mockRejectedValue(new Error('offline')))
    await user.click(screen.getByText('Sudoku Solver'))
    await user.type(screen.getByLabelText('Note'), 'x')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Not saved. Try again.')).toBeInTheDocument()
  })

  it('adds a GFG link and clears nothing else', async () => {
    const { user, onSaveLinks } = setup()
    await user.click(screen.getByText('Sudoku Solver'))
    const p = PROBLEM_ROWS.find((r) => r.title === 'Sudoku Solver')!
    await user.type(screen.getByLabelText('GFG'), 'https://www.geeksforgeeks.org/problems/solve-the-sudoku')
    await user.click(screen.getByRole('button', { name: 'Save links' }))
    expect(onSaveLinks).toHaveBeenCalledWith(p.id, {
      leetcode_url: p.leetcode_url ?? null,
      gfg_url: 'https://www.geeksforgeeks.org/problems/solve-the-sudoku',
      tuf_url: p.tuf_url ?? null,
    })
    expect(await screen.findByText('Saved')).toBeInTheDocument()
  })

  it('marks any problem done from the side panel', async () => {
    const onLog = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    renderWithQuery(
      <ProblemsView problems={PROBLEM_ROWS} today="2026-12-08" loadAttempts={async () => []} onSaveNote={vi.fn()} onLog={onLog} />,
    )
    await user.click(screen.getByText('Sudoku Solver'))
    await user.click(screen.getByRole('button', { name: 'clean' }))
    expect(onLog).toHaveBeenCalledWith(PROBLEM_ROWS[3].id, 'clean')
  })

  it('refuses a link that is not a web address', async () => {
    const { user, onSaveLinks } = setup()
    await user.click(screen.getByText('Sudoku Solver'))
    await user.type(screen.getByLabelText('GFG'), 'geeksforgeeks')
    await user.click(screen.getByRole('button', { name: 'Save links' }))
    expect(onSaveLinks).not.toHaveBeenCalled()
    expect(screen.getByText('Links must start with https://')).toBeInTheDocument()
  })

  it('pins the filters so the page opens with them next time', async () => {
    localStorage.clear()
    const first = setup()
    await first.user.selectOptions(screen.getByLabelText('Status'), 'todo')
    await first.user.click(screen.getByRole('button', { name: /Pin filters/ }))
    expect(JSON.parse(localStorage.getItem('cadence.problems.filters')!)).toMatchObject({ status: 'todo' })
    cleanup()
    setup()
    expect(screen.getByLabelText('Status')).toHaveValue('todo')
    await userEvent.click(screen.getByRole('button', { name: /Pinned/ }))
    expect(localStorage.getItem('cadence.problems.filters')).toBeNull()
  })

  it('keeps j/k inside the note field as typing', async () => {
    const { user } = setup()
    await user.click(screen.getByText('Sudoku Solver'))
    const note = screen.getByLabelText('Note')
    await user.type(note, 'jk')
    expect(note).toHaveValue('jk')
    expect(screen.getByRole('heading', { name: 'Sudoku Solver' })).toBeInTheDocument()
  })
})
