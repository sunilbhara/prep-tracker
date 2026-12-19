import { describe, expect, it } from 'vitest'
import { GROUPS, draft, fill } from './messages'

const values = {
  name: 'Priya',
  company: 'ServiceNow',
  role: 'Software Engineer',
  job: 'JB0076168',
  me: 'Sam',
  resume: 'https://shorturl.at/Ttr03',
}
const all = GROUPS.flatMap((g) => g.items)

describe('message drafts', () => {
  it('fills every placeholder', () => {
    for (const t of all) expect(fill(`${t.subject ?? ''} ${t.body}`, values)).not.toMatch(/[{}[\]]/)
  })

  it('shows missing values instead of leaving a gap', () => {
    expect(fill('Hi {name}', {})).toBe('Hi [Their name]')
  })

  it('keeps the short referral note within the free LinkedIn limit', () => {
    const short = all.find((t) => t.id === 'connect-short')!
    expect(fill(short.body, values).length).toBeLessThanOrEqual(200)
  })

  it('keeps every connection note within 300 characters', () => {
    for (const t of all.filter((t) => t.note)) expect(fill(t.body, values).length).toBeLessThanOrEqual(300)
  })

  it('leaves a job link out of connection notes', () => {
    const note = all.find((t) => t.id === 'connect')!
    expect(draft(note, { ...values, job: 'https://example.com/jobs/1' })).not.toContain('example.com')
  })

  it('mentions DSA & System Design in every first referral message', () => {
    for (const id of ['connect-short', 'connect', 'after-accept', 'hr-note', 'cold-email'])
      expect(all.find((t) => t.id === id)!.body).toContain('DSA & System Design')
  })
})
