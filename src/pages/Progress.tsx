import { useState } from 'react'
import { Activity } from '../components/Activity'
import { PageHeader } from '../components/Layout'
import { SolvedChart } from '../components/SolvedChart'
import { Bar, Stat, Ticker } from '../components/Stats'
import {
  type ProgressData,
  type ProgressWeek,
  type Replan,
  type ReviewInput,
  useAcceptReplan,
  useProgress,
  useSaveReview,
} from '../lib/data'
import { addDays, formatDay, formatShort, PLAN_START } from '../lib/plan'

// ------------------------------------------------------------------ container

export function Progress() {
  const progress = useProgress()
  const review = useSaveReview()
  const replan = useAcceptReplan()

  if (progress.isPending || progress.isError) {
    return (
      <div>
        <PageHeader title="Progress" />
        {progress.isPending ? (
          <p className="px-4 py-6 text-muted md:px-6">Loading progress</p>
        ) : (
          <div className="px-4 py-6 md:px-6">
            <p className="text-danger">Could not load progress: {progress.error.message}</p>
            <button type="button" onClick={() => progress.refetch()} className="mt-2 text-[13px] text-info hover:underline">
              Try again
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <ProgressView
      data={progress.data}
      onSaveReview={(v) => review.mutateAsync(v)}
      onAcceptReplan={(w) => replan.mutateAsync(w)}
    />
  )
}

// ------------------------------------------------------------------ view

export interface ProgressViewProps {
  data: ProgressData
  onSaveReview: (v: ReviewInput) => Promise<unknown>
  onAcceptReplan: (week: number) => Promise<unknown>
}

/** "7–13 Dec", or "28 Dec – 3 Jan" across months */
export function weekRange(start: string) {
  const [d1, m1] = formatShort(start).split(' ')
  const end = formatShort(addDays(start, 6))
  return m1 === end.split(' ')[1] ? `${d1}–${end}` : `${d1} ${m1} – ${end}`
}

export function ProgressView({ data, onSaveReview, onAcceptReplan }: ProgressViewProps) {
  const current = data.weeks.find((w) => w.week_no === data.plan_week) ?? null
  const reviewWeek = data.weeks.find((w) => w.week_no === data.review_week) ?? null
  const planned = data.totals.done + data.totals.todo
  const baseline = data.totals.done - data.totals.new_logged
  const started = data.plan_week >= 1

  return (
    <div className="pb-8">
      <PageHeader title="Progress">
        <span className="text-[13px] text-muted">
          {started ? (
            <>
              <span className="num text-text">W{Math.min(data.plan_week, 16)}</span> of <span className="num">16</span>
            </>
          ) : (
            <>Plan starts {formatDay(PLAN_START)}</>
          )}
        </span>
        {data.streak > 0 && (
          <span className="text-[13px] text-accent">
            <span className="num">{data.streak}</span> day streak
          </span>
        )}
      </PageHeader>

      <div className="grid grid-cols-2 border-b border-border text-[13px] md:grid-cols-4">
        <Stat label={current ? `Week ${current.week_no}` : 'This week'}>
          {current ? (
            <>
              <Ticker value={current.done_new} className="num text-text" />
              <span className="num text-muted">/{current.target_new}</span>
              <span className="text-muted"> new</span>
              <Bar done={current.done_new} total={current.target_new} label="Week target progress" />
            </>
          ) : (
            <span className="text-muted">Not started</span>
          )}
        </Stat>
        <Stat label="Solved">
          <Ticker value={data.totals.done} className="num text-text" />
          <span className="num text-muted">/{planned}</span>
          <Bar done={data.totals.done} total={planned} color="bg-success" label="Share of the sheet solved" />
        </Stat>
        <Stat label="Revisions this week">
          <Ticker value={current?.revisions ?? 0} className="num text-info" />
        </Stat>
        <Stat label="Mastered">
          <Ticker value={data.totals.mastered} className="num text-success" />
          <span className="text-muted"> after 21-day review</span>
        </Stat>
      </div>

      <Section title="Sunday review" tone="bg-accent">
        {reviewWeek ? (
          <ReviewForm key={reviewWeek.week_no} week={reviewWeek} replan={data.replan} onSave={onSaveReview} onAccept={onAcceptReplan} />
        ) : (
          <p className="px-4 py-3 text-[13px] text-muted md:px-6">
            First review on <span className="num">{formatDay(addDays(PLAN_START, 6))}</span>. Two minutes: contest rank, hours, one
            note.
          </p>
        )}
      </Section>

      <Section title="Activity" tone="bg-success">
        <div className="overflow-x-auto px-4 py-3 md:px-6">
          <Activity />
        </div>
      </Section>

      <Section title="Problems solved" tone="bg-accent">
        <div className="px-4 py-3 md:px-6">
          <SolvedChart weeks={data.weeks} baseline={baseline} currentWeek={data.plan_week} />
        </div>
      </Section>

      <Section title="Weeks" tone="bg-info">
        <WeeksTable weeks={data.weeks} current={data.plan_week} />
      </Section>

      <div className="grid md:grid-cols-[1fr_340px] md:divide-x md:divide-border">
        <Section title="Topics" tone="bg-success">
          <TopicBars topics={data.topics} />
        </Section>
        <Section title="Checkpoints" tone="bg-danger">
          <Checkpoints items={data.checkpoints} />
        </Section>
      </div>
    </div>
  )
}

function Section({ title, tone, children }: { title: string; tone: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 border-b border-border">
      <h2 className="flex h-9 items-center gap-2 px-4 text-[13px] font-medium text-muted md:px-6">
        <span aria-hidden className={`h-2 w-2 rounded-[1px] ${tone}`} />
        {title}
      </h2>
      {children}
    </section>
  )
}

// ------------------------------------------------------------------ review

export function replanText(r: Replan): string {
  if (r.kind === 'move_checkpoint') {
    return `Behind: ${r.backlog} planned problems still open, more than the week's target of ${r.target}. Move "${r.checkpoint}" from ${formatShort(r.from!)} to ${formatShort(r.to!)}.`
  }
  return `Ahead: no backlog. Pull ${r.topic} (${r.count} ${r.count === 1 ? 'problem' : 'problems'}) from W${r.from_week} into W${r.to_week}.`
}

function ReviewForm({
  week,
  replan,
  onSave,
  onAccept,
}: {
  week: ProgressWeek
  replan: Replan | null
  onSave: ProgressViewProps['onSaveReview']
  onAccept: ProgressViewProps['onAcceptReplan']
}) {
  const [rank, setRank] = useState(week.contest_rank?.toString() ?? '')
  const [hours, setHours] = useState(week.reviewed_at || week.hours > 0 ? String(week.hours) : '')
  const [notes, setNotes] = useState(week.notes ?? '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [accepting, setAccepting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = rank.trim() === '' ? null : Number(rank)
    const h = hours.trim() === '' ? null : Number(hours)
    if (r !== null && (!Number.isInteger(r) || r < 1)) return setError('Contest rank must be a whole number above 0.')
    if (h !== null && (Number.isNaN(h) || h < 0 || h > 168)) return setError('Hours must be between 0 and 168.')
    setError(null)
    setState('saving')
    try {
      await onSave({ week: week.week_no, contest_rank: r, hours: h, notes })
      setState('saved')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setState('idle')
    }
  }

  const accept = async () => {
    setAccepting(true)
    setError(null)
    try {
      await onAccept(week.week_no)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setAccepting(false)
    }
  }

  const input =
    'h-8 rounded-[6px] border border-border bg-bg px-2 text-[13px] placeholder:text-muted focus:border-accent focus:outline-none'

  return (
    <form onSubmit={submit} className="px-4 pb-3 text-[13px] md:px-6">
      <p className="mb-3 text-muted">
        <span className="num text-text">W{week.week_no}</span> · <span className="num">{weekRange(week.start_date)}</span>:{' '}
        <span className="num text-text">{week.done_new}</span>
        <span className="num">/{week.target_new}</span> new, <span className="num text-info">{week.revisions}</span> revisions
        {week.reviewed_at && <span> · reviewed {formatShort(week.reviewed_at.slice(0, 10))}</span>}
      </p>

      <div className="grid gap-3 md:grid-cols-[120px_120px_1fr]">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] text-muted">Contest rank</span>
          <input inputMode="numeric" value={rank} onChange={(e) => setRank(e.target.value)} placeholder="e.g. 4210" className={`${input} num`} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] text-muted">Hours</span>
          <input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="0" className={`${input} num`} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] text-muted">One note for next week</span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What worked, what to change" className={input} />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={state === 'saving'}
          className="h-8 rounded-[6px] bg-accent px-3 font-medium text-bg hover:opacity-90 disabled:opacity-50"
        >
          {week.reviewed_at ? 'Update review' : 'Save review'}
        </button>
        <span role="status" className="text-[12px] text-muted">
          {state === 'saving' ? 'Saving' : state === 'saved' ? 'Saved' : ''}
        </span>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}

      <div className="mt-3 border-t border-border pt-3">
        {week.replan ? (
          <p className="text-muted">
            Re-plan accepted: <span className="text-text">{replanText(week.replan)}</span>
          </p>
        ) : replan ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className={replan.kind === 'move_checkpoint' ? 'text-warning' : 'text-success'}>{replanText(replan)}</p>
            <button
              type="button"
              onClick={accept}
              disabled={accepting}
              className="h-8 rounded-[6px] border border-accent/50 px-2 text-accent hover:bg-accent/10 disabled:opacity-50"
            >
              Accept
            </button>
          </div>
        ) : (
          <p className="text-muted">On track. No re-plan needed.</p>
        )}
      </div>
    </form>
  )
}

// ------------------------------------------------------------------ weeks

function WeeksTable({ weeks, current }: { weeks: ProgressWeek[]; current: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-[13px]">
        <thead className="bg-surface text-left text-[12px] text-muted">
          <tr className="border-y border-border">
            <th className="h-8 px-4 font-medium md:px-6">Week</th>
            <th className="px-3 font-medium">Dates</th>
            <th className="px-3 font-medium">New</th>
            <th className="px-3 text-right font-medium">Revisions</th>
            <th className="hidden px-3 text-right font-medium sm:table-cell">Hours</th>
            <th className="px-3 text-right font-medium">Rank</th>
            <th className="hidden px-3 font-medium md:table-cell">Review</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w) => {
            const isCurrent = w.week_no === current
            const future = w.week_no > current
            const met = w.target_new > 0 && w.done_new >= w.target_new
            return (
              <tr
                key={w.week_no}
                aria-current={isCurrent ? 'date' : undefined}
                className={`h-8 border-b border-border last:border-b-0 ${isCurrent ? 'bg-accent/[0.07] shadow-[inset_2px_0_0_var(--c-accent)]' : ''} ${future ? 'text-muted' : ''}`}
              >
                <td className={`num px-4 md:px-6 ${isCurrent ? 'text-accent' : ''}`}>W{w.week_no}</td>
                <td className="num px-3 text-muted">{weekRange(w.start_date)}</td>
                <td className="px-3">
                  {w.target_new > 0 ? (
                    <span className="flex items-center gap-2">
                      <span className="num w-12">
                        <span className={met ? 'text-success' : future ? '' : 'text-text'}>{future ? '—' : w.done_new}</span>
                        <span className="text-muted">/{w.target_new}</span>
                      </span>
                      {!future && (
                        <Bar done={w.done_new} total={w.target_new} color={met ? 'bg-success' : 'bg-accent'} className="w-16" label={`${w.done_new} of ${w.target_new}`} />
                      )}
                    </span>
                  ) : (
                    <span className="text-muted">Revision week{!future && w.done_new > 0 ? ` · ${w.done_new} new` : ''}</span>
                  )}
                </td>
                <td className="num px-3 text-right">{future ? '—' : w.revisions}</td>
                <td className="num hidden px-3 text-right sm:table-cell">{future || !w.hours ? '—' : w.hours}</td>
                <td className="num px-3 text-right">{w.contest_rank ?? '—'}</td>
                <td className="hidden px-3 md:table-cell">
                  {w.reviewed_at ? (
                    <span className="text-success" title={w.notes ?? undefined}>
                      Reviewed{w.notes ? <span className="text-muted"> · {w.notes}</span> : null}
                    </span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ------------------------------------------------------------------ topics

function TopicBars({ topics }: { topics: ProgressData['topics'] }) {
  return (
    <ul className="px-4 pb-3 md:px-6">
      {topics.map((t) => {
        const complete = t.total > 0 && t.done >= t.total
        return (
          <li key={t.topic} className="flex h-8 items-center gap-3 text-[13px]">
            <span className={`w-44 shrink-0 truncate ${complete ? 'text-muted' : ''}`} title={t.topic}>
              {t.topic}
            </span>
            <Bar
              done={t.done}
              total={t.total}
              color={complete ? 'bg-success' : 'bg-accent'}
              className="flex-1"
              label={`${t.topic}: ${t.done} of ${t.total}`}
            />
            <span className="num w-14 shrink-0 text-right text-[12px]">
              <span className={complete ? 'text-success' : 'text-text'}>{t.done}</span>
              <span className="text-muted">/{t.total}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

// ------------------------------------------------------------------ checkpoints

function Checkpoints({ items }: { items: ProgressData['checkpoints'] }) {
  const next = items.find((c) => !c.met_on && c.days_left >= 0)
  return (
    <ul className="pb-2">
      {items.map((c) => {
        const moved = c.due_on !== c.original_due_on
        const status = c.met_on
          ? { text: `Met ${formatShort(c.met_on)}`, cls: 'text-success' }
          : c.days_left < 0
            ? { text: `${-c.days_left} days over`, cls: 'text-danger' }
            : { text: `in ${c.days_left} days`, cls: c === next ? 'text-accent' : 'text-muted' }
        return (
          <li
            key={c.title}
            className={`border-b border-border px-4 py-2 text-[13px] last:border-b-0 md:px-6 ${c === next ? 'shadow-[inset_2px_0_0_var(--c-accent)]' : ''}`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className={c.met_on ? 'text-muted' : ''}>{c.title}</span>
              <span className="num shrink-0">
                {moved && <s className="mr-1.5 text-muted">{formatShort(c.original_due_on)}</s>}
                {formatShort(c.due_on)}
              </span>
            </div>
            <div className={`num text-[12px] ${status.cls}`}>
              {status.text}
              {moved && <span className="font-sans text-muted"> · moved in a Sunday re-plan</span>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
