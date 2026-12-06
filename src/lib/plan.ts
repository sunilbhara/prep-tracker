export const PLAN_START = '2026-12-07' // Monday, W1 Day 1
export const PLAN_WEEKS = 16

/** Days between two ISO dates (b - a), timezone-safe. */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

/** Plan week = floor((date - 2026-12-07)/7) + 1. Day is 1..7 (Mon..Sun). */
export function planPosition(date: string): { week: number; day: number } {
  const d = daysBetween(PLAN_START, date)
  return { week: Math.floor(d / 7) + 1, day: (((d % 7) + 7) % 7) + 1 }
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Tue 8 Dec" */
export function formatDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return `${DOW[dow]} ${d} ${MON[m - 1]}`
}

/** "8 Dec" */
export function formatShort(date: string): string {
  const [, m, d] = date.split('-').map(Number)
  return `${d} ${MON[m - 1]}`
}

export const INTERVALS = [1, 3, 7, 21] as const

export function intervalLabel(step: number | null): string {
  if (step === null) return '—'
  if (step >= INTERVALS.length) return 'Mastered'
  return `${INTERVALS[step]}d`
}
