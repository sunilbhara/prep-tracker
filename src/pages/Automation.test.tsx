import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AutomationData, Suggestion } from '../lib/data'
import { renderWithQuery } from '../test/render'
import { AutomationView, runGrid } from './Automation'

const DATA: AutomationData = {
  today: '2026-12-13', // Sunday
  scan_from: '2026-12-12',
  first_runs: { nightly_close: '2026-12-01', morning_email: '2026-12-01', nudge: '2026-12-01', weekly_coach: '2026-12-06' },
  cron: { schedule: '35 18 * * *', active: true, last_run: '2026-12-12T18:35:00Z', last_status: 'succeeded' },
  runs: [
    { task: 'nightly_close', date: '2026-12-12', status: 'ok', message: 'Closed Sat 12 Dec', at: '2026-12-12T18:35:01Z' },
    { task: 'morning_email', date: '2026-12-13', status: 'sent', message: 'W1 D7', at: '2026-12-13T00:12:00Z' },
    { task: 'morning_email', date: '2026-12-12', status: 'error', message: 'Gmail connector not enabled', at: '2026-12-12T00:12:00Z' },
    { task: 'nudge', date: '2026-12-12', status: 'skipped', message: 'Logged 6 items', at: '2026-12-12T16:00:00Z' },
  ],
}

describe('runGrid', () => {
  const { dates, grid } = runGrid(DATA, 3)
  it('covers the last days up to today', () => expect(dates).toEqual(['2026-12-11', '2026-12-12', '2026-12-13']))
  it('marks ran, failed, skipped, missing and not due', () => {
    expect(grid.get('nightly_close|2026-12-12')?.state).toBe('ok')
    expect(grid.get('nightly_close|2026-12-13')?.state).toBe('not_due') // closes tomorrow night
    expect(grid.get('nightly_close|2026-12-11')?.state).toBe('missing')
    expect(grid.get('morning_email|2026-12-12')?.state).toBe('error')
    expect(grid.get('nudge|2026-12-12')?.state).toBe('skipped')
    expect(grid.get('nudge|2026-12-13')?.state).toBe('not_due') // later today
    expect(grid.get('job_scan|2026-12-11')?.state).toBe('not_due') // before scan_from
    expect(grid.get('job_scan|2026-12-12')?.state).toBe('missing')
    expect(grid.get('weekly_coach|2026-12-12')?.state).toBe('not_due') // Saturday
    expect(grid.get('weekly_coach|2026-12-13')?.state).toBe('missing')
  })
  it('does not count days before a task first reported as missing', () => {
    const g = runGrid({ ...DATA, first_runs: { nightly_close: '2026-12-12' } }, 3).grid
    expect(g.get('nightly_close|2026-12-11')?.state).toBe('not_due')
    expect(g.get('morning_email|2026-12-11')?.state).toBe('not_due') // never set up
  })
})

const SUGG: Suggestion[] = [
  {
    id: 's1', kind: 'revision_boost', week_no: 1, title: 'Extra revision: Hard Recursion', body: '3 of 4 attempts struggled.',
    payload: { topic: 'Hard Recursion', problem_ids: ['a', 'b'] }, status: 'proposed', created_at: '2026-12-13T13:30:00Z',
  },
]

describe('AutomationView', () => {
  it('shows failures with their message and lets you accept a suggestion', async () => {
    const onDecide = vi.fn()
    renderWithQuery(<AutomationView data={DATA} suggestions={SUGG} settings={null} onDecide={onDecide} />)
    expect(screen.getByRole('img', { name: /Morning email, 12 Dec: failed. Gmail connector not enabled/ })).toBeInTheDocument()
    expect(screen.getByText('Gmail connector not enabled', { selector: 'span' })).toBeInTheDocument()
    const coach = screen.getByRole('region', { name: 'Weekly coach' })
    expect(within(coach).getByText(/brings 2 weak problems into tomorrow/)).toBeInTheDocument()
    await userEvent.setup().click(within(coach).getByRole('button', { name: 'Accept' }))
    expect(onDecide).toHaveBeenCalledWith('s1', true)
  })
})
