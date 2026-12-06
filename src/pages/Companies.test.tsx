import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { companySearchLinks, type Company } from '../lib/data'
import { app } from '../test/fixtures'
import { renderWithQuery } from '../test/render'
import { CompaniesView, companyRows, todaysPicks } from './Companies'

const co = (name: string, extra: Partial<Company> = {}): Company => ({
  id: name.toLowerCase(),
  name,
  category: 'Tier 1',
  careers_url: `https://${name.toLowerCase()}.example/careers`,
  remote_friendly: false,
  priority: 1,
  excluded: false,
  notes: null,
  ...extra,
})

const COMPANIES = [
  co('Adobe'),
  co('Google'),
  co('Zoho', { category: 'Tier 4', priority: 2, careers_url: null }),
  co('Buffer', { category: 'Remote', priority: 2, remote_friendly: true }),
  co('Skipme', { excluded: true }),
]
const APPS = [
  app('Adobe', { stage: 'Closed', closed_reason: 'Rejected', applied_on: '2026-12-02' }),
  app('adobe ', { stage: 'Interviewing', applied_on: '2026-12-05', interview_on: '2026-12-09' }),
  app('Google', { stage: 'Shortlisted', applied_on: null }),
]

describe('companyRows', () => {
  it('counts applications by name, ignoring case and shortlisted jobs', () => {
    const rows = companyRows(COMPANIES, APPS)
    expect(rows.find((r) => r.name === 'Adobe')).toMatchObject({ applied: 2, interviews: 1, rejected: 1, active: 1, lastApplied: '2026-12-05' })
    expect(rows.find((r) => r.name === 'Google')).toMatchObject({ applied: 0 })
  })

  it("today's picks skip excluded and active companies, dream ones first, stable for the day", () => {
    const rows = companyRows(COMPANIES, APPS)
    const picks = todaysPicks(rows, '2026-12-10', 3)
    expect(picks.map((p) => p.name)).not.toContain('Adobe') // active application
    expect(picks.map((p) => p.name)).not.toContain('Skipme')
    expect(picks[0].name).toBe('Google')
    expect(todaysPicks(rows, '2026-12-10', 3)).toEqual(picks)
  })

  it('search links ask for entry and associate levels and exclude senior titles', () => {
    const l = companySearchLinks('Lowe’s India')
    expect(l.linkedin).toContain('f_E=2%2C3')
    expect(decodeURIComponent(l.linkedin)).toContain('NOT senior')
    expect(l.naukri).toContain('experience=3')
  })
})

describe('CompaniesView', () => {
  function setup() {
    const onSave = vi.fn()
    renderWithQuery(<CompaniesView companies={COMPANIES} apps={APPS} today="2026-12-10" onSave={onSave} />)
    return { user: userEvent.setup(), onSave }
  }

  it('lists companies with their numbers and hides excluded ones', () => {
    setup()
    const row = screen.getAllByRole('row').find((r) => within(r).queryByText('Adobe'))!
    expect(within(row).getAllByText('2')[0]).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Skipme/ })).not.toBeInTheDocument()
    // no careers page: falls back to a web search
    const zoho = screen.getAllByRole('link', { name: /Zoho/ })[0]
    expect(zoho.getAttribute('href')).toContain('google.com/search')
  })

  it('filters remote-friendly and changes priority', async () => {
    const { user, onSave } = setup()
    await user.selectOptions(screen.getByLabelText('Show'), 'remote')
    expect(screen.getByText('1 shown')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Priority for Buffer'), '3')
    expect(onSave).toHaveBeenCalledWith('buffer', { priority: 3 })
  })
})
