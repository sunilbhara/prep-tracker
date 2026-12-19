import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { plan, problem } from '../test/fixtures'
import { TodayView, type TodayViewProps } from './Today'

function setup(over: Partial<TodayViewProps> = {}) {
  const props: TodayViewProps = {
    plan: plan(),
    onLog: vi.fn(),
    onUndo: vi.fn(),
    onPrep: vi.fn(),
    onLightDay: vi.fn(),
    ...over,
  }
  render(<TodayView {...props} />)
  return props
}

describe('TodayView', () => {
  it('renders header, sections and stats from the engine plan', () => {
    setup()
    expect(screen.getByText(/week 1 day 2/)).toBeInTheDocument()
    for (const h of ['Solve', 'Revise', 'Tonight']) expect(screen.getByRole('region', { name: new RegExp(h) })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Catch-up/ })).not.toBeInTheDocument()
    expect(screen.getByText('Heaps, Greedy and backlog done')).toBeInTheDocument()
  })

  it('logs an outcome by click', async () => {
    const user = userEvent.setup()
    const p = setup()
    const solve = screen.getByRole('region', { name: /Solve/ })
    await user.click(within(solve).getAllByRole('button', { name: /Struggled/ })[1])
    expect(p.onLog).toHaveBeenCalledWith(p.plan.solve[1].id, 'struggled')
  })

  it('logs the current row with keys, j moves down', async () => {
    const user = userEvent.setup()
    const p = setup()
    await user.keyboard('j3')
    expect(p.onLog).toHaveBeenCalledWith(p.plan.solve[1].id, 'failed')
  })

  it('marks a prep item done', async () => {
    const user = userEvent.setup()
    const p = setup()
    await user.click(within(screen.getByRole('region', { name: /Tonight/ })).getByRole('button', { name: /Done/ }))
    expect(p.onPrep).toHaveBeenCalledWith('r1', true)
  })

  it('shows logged items with undo', async () => {
    const user = userEvent.setup()
    const base = plan()
    base.solve[0] = { ...base.solve[0], done: true, outcome: 'clean', attempt_id: 'a1' }
    const p = setup({ plan: base })
    const logged = screen.getByRole('region', { name: 'Logged today' })
    expect(within(logged).getByText('Clean')).toBeInTheDocument()
    await user.click(within(logged).getByRole('button', { name: /Undo Reverse Pairs/ }))
    expect(p.onUndo).toHaveBeenCalledWith(base.solve[0].id, 'a1')
    expect(within(screen.getByRole('region', { name: /Solve/ })).getAllByRole('button', { name: /Clean/ })).toHaveLength(2)
  })

  it('toggles light day through the engine', async () => {
    const user = userEvent.setup()
    const p = setup()
    await user.click(screen.getByLabelText('Light day'))
    expect(p.onLightDay).toHaveBeenCalledWith(true)
  })

  it('comeback day: zero-day line, easy win label', () => {
    setup({
      plan: plan({
        day_type: 'comeback',
        yesterday_zero: true,
        message: "Don't miss two days in a row.",
        revise: [problem('Two Sum', { easy_win: true, interval_step: 4 })],
      }),
    })
    expect(screen.getByText("Don't miss two days in a row.")).toBeInTheDocument()
    expect(screen.getByText(/Comeback day/)).toBeInTheDocument()
    expect(screen.getByText('Easy win')).toBeInTheDocument()
  })

  it('shows the catch-up section and trimmed items when present', () => {
    setup({
      plan: plan({
        catch_up: { size: 2, items: [problem('Matrix Median', { difficulty: 'Hard' })] },
        trimmed: [{ title: 'Linear Search', reason: 'Easy, topic at least 90% done', on: '2026-12-11' }],
      }),
    })
    expect(within(screen.getByRole('region', { name: /Catch-up/ })).getByText('Matrix Median')).toBeInTheDocument()
    expect(screen.getByText('Easy, topic at least 90% done')).toBeInTheDocument()
  })

  it('off day shows no list and no light-day control', () => {
    setup({ plan: plan({ day_type: 'off', solve: [], revise: [], tonight: [] }) })
    expect(screen.getByText('Off day. Nothing planned.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Light day')).not.toBeInTheDocument()
  })
})
