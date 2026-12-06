import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Resume } from '../lib/data'
import { app } from '../test/fixtures'
import { renderWithQuery } from '../test/render'
import { PlanView } from './Plan'
import { ResumesView, resumeUsage } from './Resumes'

const R = (name: string, extra: Partial<Resume> = {}): Resume => ({
  id: name, name, kind: 'tailored', target: null, overleaf_url: null, pdf_url: null, changes: null, status: 'draft',
  created_at: '2026-12-10T10:00:00Z', ...extra,
})

describe('Resumes', () => {
  const apps = [
    app('A', { resume_id: 'backend-v1', stage: 'Interviewing', applied_on: '2026-12-01' }),
    app('B', { resume_id: 'backend-v1', stage: 'Applied', applied_on: '2026-12-02' }),
    app('C', { resume_id: 'backend-v1', stage: 'Shortlisted', applied_on: null }),
  ]

  it('counts applications sent with each resume and their interviews', () => {
    expect(resumeUsage(apps).get('backend-v1')).toEqual({ sent: 2, interviews: 1 })
  })

  it('lists resumes with links and adds one', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    renderWithQuery(
      <ResumesView
        resumes={[R('master', { kind: 'master', status: 'approved', overleaf_url: 'https://www.overleaf.com/project/x' }), R('backend-v1')]}
        apps={apps}
        onSave={onSave}
        onDelete={vi.fn()}
      />,
    )
    expect(screen.getByText('to review')).toHaveTextContent('1 to review')
    expect(screen.getByRole('link', { name: /Overleaf/ })).toHaveAttribute('href', 'https://www.overleaf.com/project/x')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Add resume/ }))
    await user.type(screen.getByLabelText('Name'), 'frontend-v1')
    await user.click(screen.getAllByRole('button', { name: 'Add resume' }).at(-1)!)
    expect(onSave).toHaveBeenCalledWith(undefined, expect.objectContaining({ name: 'frontend-v1', kind: 'tailored', status: 'draft' }))
  })
})

describe('Plan', () => {
  it('marks the current phase', () => {
    renderWithQuery(<PlanView today="2026-12-21" />)
    expect(screen.getByText('Week 3')).toBeInTheDocument()
    expect(document.querySelector('[aria-current="step"] h2')).toHaveTextContent('Foundation')
  })
})
