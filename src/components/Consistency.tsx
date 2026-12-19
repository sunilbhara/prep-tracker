import { dailyLine } from '../lib/dailyLines'
import { addDays, planPosition } from '../lib/plan'
import { ActivityGrid, countByDay, streaks, useActivity } from './Activity'

/** The place on Today that is about keeping going: today's line, the streak record, and the calendar. */
export function Consistency({ today, streak, comeback = false }: { today: string; streak: number; comeback?: boolean }) {
  const q = useActivity(16)
  const entries = q.data ?? []
  const active = new Set(countByDay(entries).keys())
  // the plan's own streak is the one that counts (light days included); the calendar only finds the record
  const current = streak
  const best = Math.max(streak, streaks(active, today).best)
  const last30 = [...active].filter((d) => d > addDays(today, -30) && d <= today).length
  const loading = !q.data
  const week = Math.max(1, planPosition(today).week)

  return (
    <section aria-label="Consistency" className="border-b border-border px-4 py-5 md:px-6">
      <blockquote className="max-w-[62ch] border-l-2 border-accent pl-4 text-[18px] leading-7 text-text">
        {dailyLine(today, week, comeback)}
      </blockquote>
      <div className="mt-5 flex flex-wrap items-start gap-x-10 gap-y-5">
        <dl className="grid grid-cols-3 gap-6 sm:grid-cols-1 sm:gap-4">
          <div>
            <dt className="text-[13px] text-muted">Current streak</dt>
            <dd className="num text-[26px] leading-8 text-accent">
              {current}
              <span className="ml-1 text-[13px] text-muted">{current === 1 ? 'day' : 'days'}</span>
            </dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted">Best streak</dt>
            <dd className="num text-[26px] leading-8">
              {loading ? '–' : best}
              <span className="ml-1 text-[13px] text-muted">{best === 1 ? 'day' : 'days'}</span>
            </dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted">Last 30 days</dt>
            <dd className="num text-[26px] leading-8 text-success">
              {loading ? '–' : last30}
              <span className="ml-1 text-[13px] text-muted">active</span>
            </dd>
          </div>
        </dl>
        <div className="max-w-full overflow-x-auto p-1 sm:shrink-0 sm:overflow-visible">
          {q.isError ? (
            <p className="text-[13px] text-danger">Could not load activity: {q.error.message}</p>
          ) : (
            <ActivityGrid entries={entries} today={today} />
          )}
        </div>
      </div>
    </section>
  )
}
