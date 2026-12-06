// Job-search analytics, computed from the applications list. Pure: easy to test.
import type { Application } from './data'

export interface Breakdown {
  key: string
  applied: number
  responded: number
  interviews: number
  offers: number
  /** interviews / applied, null when nothing applied */
  interviewRate: number | null
}

export interface AppStats {
  shortlisted: number
  applied: number
  active: number
  responded: number
  oa: number
  interviews: number
  offers: number
  rejected: number
  /** Still at Applied with no reply 21+ days after applying */
  noReply: number
  responseRate: number | null
  interviewRate: number | null
  offerRate: number | null
  medianDaysToResponse: number | null
  thisWeek: number
  weeks: { start: string; applied: number; interviews: number }[]
  byType: Breakdown[]
  bySource: Breakdown[]
  byReferral: Breakdown[]
  byMatch: Breakdown[]
  closedReasons: { reason: string; n: number }[]
}

const DAY = 86_400_000
const toTime = (d: string) => Date.parse(`${d}T00:00:00Z`)
const addDays = (d: string, n: number) => new Date(toTime(d) + n * DAY).toISOString().slice(0, 10)
const daysBetween = (a: string, b: string) => Math.round((toTime(b) - toTime(a)) / DAY)
const ratio = (n: number, d: number) => (d > 0 ? n / d : null)

/** Monday of the week containing d. */
export function weekStart(d: string): string {
  const dow = new Date(toTime(d)).getUTCDay() // 0 Sun
  return addDays(d, -((dow + 6) % 7))
}

export const isApplied = (a: Application) => a.stage !== 'Shortlisted' && a.applied_on !== null
export const hasInterview = (a: Application) =>
  !!a.interview_on || !!a.offer_on || a.stage === 'Interviewing' || a.stage === 'Offer'
export const hasOffer = (a: Application) =>
  !!a.offer_on || a.stage === 'Offer' || a.closed_reason === 'Accepted offer' || a.closed_reason === 'Declined offer'
/** Any reply from the company: an OA, an interview, an offer, or a rejection. */
export const hasResponse = (a: Application) => !!a.oa_on || a.stage === 'OA' || hasInterview(a) || a.closed_reason === 'Rejected'

/** First reply date we know of. */
function responseDate(a: Application): string | null {
  const dates = [a.oa_on, a.interview_on, a.offer_on, a.closed_reason === 'Rejected' ? a.closed_on : null].filter(
    (d): d is string => !!d,
  )
  return dates.length ? dates.sort()[0] : null
}

function breakdown(apps: Application[], keyOf: (a: Application) => string | null, order?: string[]): Breakdown[] {
  const groups = new Map<string, Application[]>()
  for (const a of apps) {
    if (!isApplied(a)) continue
    const k = keyOf(a)
    if (k === null) continue
    groups.set(k, [...(groups.get(k) ?? []), a])
  }
  const rows = [...groups].map(([key, list]) => {
    const interviews = list.filter(hasInterview).length
    return {
      key,
      applied: list.length,
      responded: list.filter(hasResponse).length,
      interviews,
      offers: list.filter(hasOffer).length,
      interviewRate: ratio(interviews, list.length),
    }
  })
  return order
    ? rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
    : rows.sort((a, b) => b.applied - a.applied || a.key.localeCompare(b.key))
}

function median(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export const MATCH_BANDS = ['80 and above', '60 to 79', 'Below 60', 'No score'] as const
export function matchBand(score: number | null): string {
  if (score === null) return 'No score'
  return score >= 80 ? '80 and above' : score >= 60 ? '60 to 79' : 'Below 60'
}

export function appStats(apps: Application[], today: string, weeksBack = 8): AppStats {
  const applied = apps.filter(isApplied)
  const responded = applied.filter(hasResponse)
  const interviews = applied.filter(hasInterview).length
  const offers = applied.filter(hasOffer).length

  const thisMonday = weekStart(today)
  const weeks = Array.from({ length: weeksBack }, (_, i) => {
    const start = addDays(thisMonday, -7 * (weeksBack - 1 - i))
    const end = addDays(start, 7)
    const inWeek = (d: string | null) => !!d && d >= start && d < end
    return {
      start,
      applied: applied.filter((a) => inWeek(a.applied_on)).length,
      interviews: applied.filter((a) => inWeek(a.interview_on)).length,
    }
  })

  const reasons = new Map<string, number>()
  for (const a of apps)
    if (a.stage === 'Closed') reasons.set(a.closed_reason ?? 'Not given', (reasons.get(a.closed_reason ?? 'Not given') ?? 0) + 1)

  return {
    shortlisted: apps.filter((a) => a.stage === 'Shortlisted').length,
    applied: applied.length,
    active: apps.filter((a) => a.stage !== 'Closed' && a.stage !== 'Shortlisted').length,
    responded: responded.length,
    oa: applied.filter((a) => !!a.oa_on || a.stage === 'OA').length,
    interviews,
    offers,
    rejected: apps.filter((a) => a.closed_reason === 'Rejected').length,
    noReply: applied.filter((a) => a.stage === 'Applied' && daysBetween(a.applied_on!, today) >= 21).length,
    responseRate: ratio(responded.length, applied.length),
    interviewRate: ratio(interviews, applied.length),
    offerRate: ratio(offers, applied.length),
    medianDaysToResponse: median(
      responded.flatMap((a) => {
        const r = responseDate(a)
        return r ? [Math.max(0, daysBetween(a.applied_on!, r))] : []
      }),
    ),
    thisWeek: weeks[weeks.length - 1]?.applied ?? 0,
    weeks,
    byType: breakdown(apps, (a) => (a.entry_type === 'automated' ? 'Automated' : 'Manual'), ['Manual', 'Automated']),
    bySource: breakdown(apps, (a) => a.source?.trim() || 'Not given'),
    byReferral: breakdown(apps, (a) => (a.referral ? 'With referral' : 'Without referral'), [
      'With referral',
      'Without referral',
    ]),
    byMatch: breakdown(apps, (a) => (a.entry_type === 'automated' ? matchBand(a.match_score) : null), [...MATCH_BANDS]),
    closedReasons: [...reasons].map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n),
  }
}

export const pct = (r: number | null) => (r === null ? '-' : `${Math.round(r * 100)}%`)
