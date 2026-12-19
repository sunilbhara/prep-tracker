import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { app } from '../test/fixtures'
import { renderWithQuery } from '../test/render'
import { ApplicationsView } from './Applications'

const APPS = [
  app('Acme', { stage: 'Applied', next_step: 'Ping recruiter', next_step_on: '2026-12-07' }),
  app('Globex', { stage: 'OA', next_step_on: '2026-12-20' }),
  app('Initech', { stage: 'Closed', role: null }),
]

function setup(apps = APPS) {
  const user = userEvent.setup()
  const onSave = vi.fn().mockResolvedValue(undefined)
  const onDelete = vi.fn().mockResolvedValue(undefined)
  renderWithQuery(<ApplicationsView apps={apps} today="2026-12-08" onSave={onSave} onDelete={onDelete} />)
  return { user, onSave, onDelete }
}

describe('Applications', () => {
  it('lists applications under their stage', () => {
    setup()
    expect(within(screen.getByRole('region', { name: 'Applied' })).getByText('Acme')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'OA' })).getByText('Globex')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Offer' })).getByText('None')).toBeInTheDocument()
    expect(screen.getByText('2', { selector: '.num.text-text' })).toBeInTheDocument() // active count
  })

  it('shows an overdue next step in red', () => {
    setup()
    const date = within(screen.getByRole('region', { name: 'Applied' })).getByText('7 Dec')
    expect(date).toHaveClass('text-danger')
  })

  it('adds an application with n', async () => {
    const { user, onSave } = setup()
    await user.keyboard('n')
    await user.type(screen.getByLabelText('Company'), 'Hooli')
    await user.type(screen.getByLabelText('Role'), 'Backend')
    await user.click(screen.getByRole('button', { name: 'Add application' }))
    expect(onSave).toHaveBeenCalledWith(undefined, expect.objectContaining({
      company: 'Hooli', role: 'Backend', stage: 'Applied', applied_on: '2026-12-08', source: null,
    }))
    await waitFor(() => expect(screen.queryByRole('complementary')).not.toBeInTheDocument())
  })

  it('requires a company', async () => {
    const { user, onSave } = setup()
    await user.click(screen.getByRole('button', { name: /New/ }))
    await user.click(screen.getByRole('button', { name: 'Add application' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Company is required.')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('moves an application to another stage', async () => {
    const { user, onSave } = setup()
    await user.click(screen.getByText('Globex'))
    await user.selectOptions(screen.getByLabelText('Stage'), 'Interviewing')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const [id, draft] = onSave.mock.calls[0]
    expect(id).toBe(APPS[1].id)
    expect(draft).toMatchObject({ company: 'Globex', stage: 'Interviewing' })
    expect(draft).not.toHaveProperty('id')
  })

  it('deletes only after confirming', async () => {
    const { user, onDelete } = setup()
    await user.click(screen.getByText('Initech'))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))
    expect(onDelete).toHaveBeenCalledWith(APPS[2].id)
  })

  it('filters automated entries and shows their match on the card', async () => {
    const { user } = setup([
      ...APPS,
      app('Umbrella', { stage: 'Shortlisted', applied_on: null, entry_type: 'automated', match_score: 84, referral: true }),
    ])
    const shortlisted = screen.getByRole('region', { name: 'Shortlisted' })
    expect(within(shortlisted).getByText('Automated · 84 match · Referral')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Entry type'), 'automated')
    expect(screen.queryByText('Acme')).not.toBeInTheDocument()
    expect(screen.getByText('Umbrella')).toBeInTheDocument()
  })

  it('asks why when closing, and sends the new fields', async () => {
    const { user, onSave } = setup()
    await user.click(screen.getByText('Globex'))
    expect(screen.queryByLabelText('Closed because')).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Stage'), 'Closed')
    await user.selectOptions(screen.getByLabelText('Closed because'), 'Rejected')
    await user.type(screen.getByLabelText('Match score'), '77')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const [, draft] = onSave.mock.calls[0]
    expect(draft).toMatchObject({ stage: 'Closed', closed_reason: 'Rejected', match_score: 77, entry_type: 'manual' })
    expect(draft).not.toHaveProperty('oa_on')
  })

  it('marks a job not relevant only with a reason', async () => {
    const { user, onSave } = setup()
    await user.click(screen.getByText('Globex'))
    await user.click(screen.getByRole('button', { name: 'Not relevant' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Say why this job is not relevant.')
    expect(onSave).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('Why not relevant'), 'Asks 4+ years')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSave.mock.calls[0][1]).toMatchObject({
      stage: 'Closed', closed_reason: 'Not relevant', relevance_note: 'Asks 4+ years',
    })
  })

  it('switches to analytics', async () => {
    const { user } = setup([
      app('A', { stage: 'Interviewing', applied_on: '2026-12-01', interview_on: '2026-12-05' }),
      app('B', { stage: 'Applied', applied_on: '2026-12-02' }),
    ])
    await user.click(screen.getByRole('tab', { name: 'Analytics' }))
    const funnel = screen.getByRole('region', { name: 'Funnel' })
    expect(within(funnel).getByRole('img', { name: 'Interview: 1' })).toBeInTheDocument()
    expect(screen.getAllByText('50%').length).toBeGreaterThan(0) // response and interview rate
  })

  it('keeps the form open and shows the error when saving fails', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn().mockRejectedValue(new Error('network down'))
    renderWithQuery(<ApplicationsView apps={APPS} today="2026-12-08" onSave={onSave} onDelete={vi.fn()} />)
    await user.click(screen.getByText('Acme'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('network down')
    expect(screen.getByRole('complementary', { name: 'Application' })).toBeInTheDocument()
  })
})
