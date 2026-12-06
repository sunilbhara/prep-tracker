import { app } from '../test/fixtures'
import { appStats, matchBand, pct, weekStart } from './appStats'

const TODAY = '2026-12-30' // Wednesday

const APPS = [
  app('Shortlisted Co', { stage: 'Shortlisted', applied_on: null, entry_type: 'automated', match_score: 85 }),
  app('Ghost', { stage: 'Applied', applied_on: '2026-12-01', source: 'LinkedIn' }), // 29 days, no reply
  app('Fresh', { stage: 'Applied', applied_on: '2026-12-28', source: 'LinkedIn' }), // this week
  app('Oa Co', { stage: 'OA', applied_on: '2026-12-10', oa_on: '2026-12-14', source: 'Naukri', entry_type: 'automated', match_score: 72 }),
  app('Int Co', {
    stage: 'Interviewing', applied_on: '2026-12-15', interview_on: '2026-12-29', referral: true, source: 'Referral',
  }),
  app('Offer Co', {
    stage: 'Offer', applied_on: '2026-12-02', oa_on: '2026-12-04', interview_on: '2026-12-08', offer_on: '2026-12-20',
    referral: true, source: 'Referral', entry_type: 'automated', match_score: 91,
  }),
  app('Rej Co', {
    stage: 'Closed', applied_on: '2026-12-05', closed_on: '2026-12-11', closed_reason: 'Rejected', source: 'LinkedIn',
    entry_type: 'automated', match_score: 55,
  }),
  app('Quiet Co', { stage: 'Closed', applied_on: '2026-11-20', closed_on: '2026-12-20', closed_reason: 'No response' }),
]

describe('appStats', () => {
  const s = appStats(APPS, TODAY)

  it('counts the funnel; shortlisted jobs are not applications yet', () => {
    expect(s).toMatchObject({ shortlisted: 1, applied: 7, responded: 4, oa: 2, interviews: 2, offers: 1, rejected: 1, noReply: 1 })
    expect(s.active).toBe(5)
  })

  it('computes rates against applied', () => {
    expect(pct(s.responseRate)).toBe('57%')
    expect(pct(s.interviewRate)).toBe('29%')
    expect(pct(s.offerRate)).toBe('14%')
    expect(pct(null)).toBe('-')
  })

  it('median days from applying to the first reply', () => {
    // Oa 4, Int 14, Offer 2, Rej 6 -> median of [2,4,6,14] = 5
    expect(s.medianDaysToResponse).toBe(5)
  })

  it('groups applied and interviews by Monday weeks, oldest first', () => {
    expect(s.weeks).toHaveLength(8)
    expect(s.weeks.at(-1)).toEqual({ start: '2026-12-28', applied: 1, interviews: 1 })
    expect(s.thisWeek).toBe(1)
    expect(weekStart('2027-01-03')).toBe('2026-12-28') // Sunday belongs to the week before
  })

  it('breaks down by entry type, referral, source and match band', () => {
    expect(s.byType).toEqual([
      expect.objectContaining({ key: 'Manual', applied: 4, interviews: 1 }),
      expect.objectContaining({ key: 'Automated', applied: 3, interviews: 1, offers: 1 }),
    ])
    expect(s.byReferral[0]).toMatchObject({ key: 'With referral', applied: 2, interviews: 2, interviewRate: 1 })
    expect(s.bySource[0]).toMatchObject({ key: 'LinkedIn', applied: 3 })
    expect(s.byMatch.map((b) => b.key)).toEqual(['80 and above', '60 to 79', 'Below 60'])
    expect(matchBand(null)).toBe('No score')
  })

  it('lists closed reasons', () => {
    expect(s.closedReasons).toEqual([
      { reason: 'Rejected', n: 1 },
      { reason: 'No response', n: 1 },
    ])
  })

  it('handles no applications', () => {
    const e = appStats([], TODAY)
    expect(e.applied).toBe(0)
    expect(e.responseRate).toBeNull()
    expect(e.medianDaysToResponse).toBeNull()
  })
})
