import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { solvedSeries } from '../components/SolvedChart'
import type { ProgressData, ProgressWeek } from '../lib/data'
import { renderWithQuery } from '../test/render'
import { ProgressView, replanText, weekRange } from './Progress'

const week = (n: number, extra: Partial<ProgressWeek> = {}): ProgressWeek => ({
  week_no: n, start_date: ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'][n - 1], target_new: [21, 19, 19, 18][n - 1],
  done_new: 0, revisions: 0, hours: 0, contest_rank: null, notes: null, reviewed_at: null, checkpoint_date: null, replan: null,
  ...extra,
})

function data(extra: Partial<ProgressData> = {}): ProgressData {
  return {
    date: '2026-12-13', plan_week: 1, review_week: 1, streak: 5,
    totals: { done: 270, todo: 144, skipped: 3, mastered: 40, new_logged: 12 },
    weeks: [week(1, { done_new: 12, revisions: 20 }), week(2), week(3), week(4, { checkpoint_date: '2027-01-03' })],
    topics: [{ topic: 'Array - Medium', step: 3, done: 24, total: 26 }, { topic: 'Basics', step: 1, done: 3, total: 3 }],
    checkpoints: [
      { title: 'Heaps, Greedy and backlog done', due_on: '2027-01-10', original_due_on: '2027-01-03', met_on: null, days_left: 28 },
      { title: 'DP and Graphs done', due_on: '2027-01-24', original_due_on: '2027-01-24', met_on: null, days_left: 42 },
    ],
    replan: { kind: 'move_checkpoint', week: 1, backlog: 30, target: 21, checkpoint: 'Heaps, Greedy and backlog done', from: '2027-01-03', to: '2027-01-10' },
    ...extra,
  }
}

function setup(d = data()) {
  const user = userEvent.setup()
  const onSaveReview = vi.fn().mockResolvedValue(undefined)
  const onAcceptReplan = vi.fn().mockResolvedValue(undefined)
  renderWithQuery(<ProgressView data={d} onSaveReview={onSaveReview} onAcceptReplan={onAcceptReplan} />)
  return { user, onSaveReview, onAcceptReplan }
}

describe('Progress', () => {
  it('saves the Sunday review', async () => {
    const { user, onSaveReview } = setup()
    await user.type(screen.getByLabelText('Contest rank'), '4210')
    await user.type(screen.getByLabelText('Hours'), '11.5')
    await user.type(screen.getByLabelText('One note for next week'), 'More DP')
    await user.click(screen.getByRole('button', { name: 'Save review' }))
    expect(onSaveReview).toHaveBeenCalledWith({ week: 1, contest_rank: 4210, hours: 11.5, notes: 'More DP' })
    expect(await screen.findByText('Saved')).toBeInTheDocument()
  })

  it('rejects a bad rank without saving', async () => {
    const { user, onSaveReview } = setup()
    await user.type(screen.getByLabelText('Contest rank'), '-3')
    await user.click(screen.getByRole('button', { name: 'Save review' }))
    expect(screen.getByRole('alert')).toHaveTextContent('whole number')
    expect(onSaveReview).not.toHaveBeenCalled()
  })

  it('offers the re-plan and accepts it in one tap', async () => {
    const { user, onAcceptReplan } = setup()
    expect(screen.getByText(/Behind: 30 planned problems/)).toHaveTextContent('from 3 Jan to 10 Jan')
    await user.click(screen.getByRole('button', { name: 'Accept' }))
    expect(onAcceptReplan).toHaveBeenCalledWith(1)
  })

  it('shows an accepted re-plan instead of a button', () => {
    const accepted = { ...data().replan!, accepted_at: '2026-12-13T10:00:00Z' }
    setup(data({ replan: null, weeks: [week(1, { replan: accepted, reviewed_at: '2026-12-13T10:00:00Z' }), week(2)] }))
    expect(screen.getByText(/Re-plan accepted/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Update review' })).toBeInTheDocument()
  })

  it('explains when the first review is before the plan starts', () => {
    setup(data({ plan_week: 0, review_week: null, replan: null }))
    expect(screen.getByText(/First review on/)).toHaveTextContent('Sun 13 Dec')
    expect(screen.getByText(/Plan starts Mon 7 Dec/)).toBeInTheDocument()
  })

  it('marks the current week and shows a moved checkpoint with its original date', () => {
    setup()
    const rows = within(screen.getByRole('region', { name: 'Weeks' })).getAllByRole('row')
    expect(rows[1]).toHaveAttribute('aria-current', 'date')
    const cps = screen.getByRole('region', { name: 'Checkpoints' })
    expect(within(cps).getByText('3 Jan').tagName).toBe('S')
    expect(within(cps).getByText(/moved in a Sunday re-plan/)).toBeInTheDocument()
  })

  it('lists topic completion', () => {
    setup()
    expect(screen.getByRole('img', { name: 'Array - Medium: 24 of 26' })).toBeInTheDocument()
  })
})

describe('progress helpers', () => {
  it('builds cumulative planned and solved series', () => {
    const weeks = [week(1, { done_new: 10 }), week(2, { done_new: 5 }), week(3)]
    expect(solvedSeries(weeks, 250, 2)).toEqual({ planned: [271, 290, 309], solved: [260, 265] })
    expect(solvedSeries(weeks, 250, 0).solved).toEqual([])
  })

  it('words both re-plan kinds', () => {
    expect(replanText({ kind: 'pull_forward', week: 2, backlog: 0, target: 19, topic: 'Tries', count: 1, from_week: 4, to_week: 3 }))
      .toBe('Ahead: no backlog. Pull Tries (1 problem) from W4 into W3.')
  })

  it('formats week ranges within and across months', () => {
    expect(weekRange('2026-12-07')).toBe('7–13 Dec')
    expect(weekRange('2026-12-28')).toBe('28 Dec – 3 Jan')
  })
})
