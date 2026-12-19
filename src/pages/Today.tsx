import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Flame, Undo2 } from 'lucide-react'
import { SiteLinks } from '../components/SiteLinks'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PageHeader } from '../components/Layout'
import { Momentum } from '../components/Momentum'
import { DifficultyText, IntervalLadder, OutcomeText } from '../components/Text'
import {
  isPrePlan,
  type PlanPrep,
  type PrePlan,
  type PlanProblem,
  type TodayPlan,
  useCompletePrep,
  useLogOutcome,
  useSetDayType,
  useTodayPlan,
  useUndoAttempt,
} from '../lib/engine'
import { base } from '../lib/motion'
import { formatDay, formatShort } from '../lib/plan'
import type { Outcome } from '../lib/types'

type RowKind = 'solve' | 'revise' | 'catchup' | 'tonight'
interface Row {
  key: string
  kind: RowKind
  problem?: PlanProblem
  prep?: PlanPrep
}

const OUTCOMES: { value: Outcome; label: string; key: string; cls: string }[] = [
  { value: 'clean', label: 'Clean', key: '1', cls: 'text-success border-success/30 hover:bg-success/12 hover:border-success/60' },
  { value: 'struggled', label: 'Struggled', key: '2', cls: 'text-warning border-warning/30 hover:bg-warning/12 hover:border-warning/60' },
  { value: 'failed', label: 'Failed', key: '3', cls: 'text-danger border-danger/30 hover:bg-danger/12 hover:border-danger/60' },
]
const DONE_CLS = 'text-prep border-prep/30 hover:bg-prep/12 hover:border-prep/60'

/** Each section owns one hue: Solve amber, Revise blue, Catch-up red (overdue), Tonight teal. */
const TONE: Record<RowKind, { title: string; bar: string; text: string; tint: string; hint: string }> = {
  solve: { title: 'Solve', bar: 'bg-accent', text: 'text-accent', tint: 'bg-accent/[0.07]', hint: 'New problems from the plan' },
  revise: { title: 'Revise', bar: 'bg-info', text: 'text-info', tint: 'bg-info/[0.07]', hint: 'Due revisions, oldest first' },
  catchup: { title: 'Catch-up', bar: 'bg-danger', text: 'text-danger', tint: 'bg-danger/[0.07]', hint: 'Missed earlier this week' },
  tonight: { title: 'Tonight', bar: 'bg-prep', text: 'text-prep', tint: 'bg-prep/[0.07]', hint: 'Second track' },
}

// ------------------------------------------------------------------ container

export function Today() {
  const plan = useTodayPlan()
  const logOutcome = useLogOutcome()
  const undo = useUndoAttempt()
  const prep = useCompletePrep()
  const dayType = useSetDayType()

  const failed = [logOutcome, undo, prep, dayType].find((m) => m.isError)

  if (plan.isPending) {
    return (
      <div className="mx-auto max-w-[960px]">
        <PageHeader title="Today" />
        <p className="px-4 py-6 text-muted md:px-6">Loading today's plan</p>
      </div>
    )
  }
  if (plan.isError) {
    return (
      <div className="mx-auto max-w-[960px]">
        <PageHeader title="Today" />
        <div className="px-4 py-6 md:px-6">
          <p className="text-danger">Could not load today's plan: {plan.error.message}</p>
          <button type="button" onClick={() => plan.refetch()} className="mt-2 text-[13px] text-info hover:underline">
            Try again
          </button>
        </div>
      </div>
    )
  }

  if (isPrePlan(plan.data)) return <BeforeStart plan={plan.data} />

  return (
    <TodayView
      plan={plan.data}
      error={failed?.error?.message ?? null}
      dayTypeBusy={dayType.isPending}
      onLog={(problemId, outcome) => logOutcome.mutate({ problemId, outcome })}
      onUndo={(problemId, attemptId) => undo.mutate({ problemId, attemptId })}
      onPrep={(itemId, done) => prep.mutate({ itemId, done })}
      onLightDay={(light) => dayType.mutate({ date: plan.data.date, type: light ? 'light' : 'normal' })}
      momentum={<Momentum topics={[...plan.data.solve, ...plan.data.revise].map((p) => p.topic)} />}
    />
  )
}

// ------------------------------------------------------------------ view

export interface TodayViewProps {
  plan: TodayPlan
  error?: string | null
  dayTypeBusy?: boolean
  onLog: (problemId: string, outcome: Outcome) => void
  onUndo: (problemId: string, attemptId: string) => void
  onPrep: (itemId: string, done: boolean) => void
  onLightDay: (light: boolean) => void
  momentum?: React.ReactNode
}

export function TodayView({ plan, error, dayTypeBusy, onLog, onUndo, onPrep, onLightDay, momentum }: TodayViewProps) {
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const rowRefs = useRef(new Map<string, HTMLDivElement>())

  const all = useMemo(() => {
    const mk = (kind: RowKind, items: PlanProblem[]): Row[] =>
      items.map((problem) => ({ key: `${kind}:${problem.id}`, kind, problem }))
    return [
      { kind: 'solve' as const, rows: mk('solve', plan.solve) },
      { kind: 'revise' as const, rows: mk('revise', plan.revise) },
      { kind: 'catchup' as const, rows: mk('catchup', plan.catch_up.items) },
      {
        kind: 'tonight' as const,
        rows: plan.tonight.map((prep): Row => ({ key: `tonight:${prep.id}`, kind: 'tonight', prep })),
      },
    ]
  }, [plan])

  const isDone = (r: Row) => (r.problem ? r.problem.done : !!r.prep?.done)
  const sections = all
    .map((s) => ({ ...s, open: s.rows.filter((r) => !isDone(r)), total: s.rows.length }))
    // Catch-up only shows on days that have catch-up slots
    .filter((s) => s.kind !== 'catchup' || s.total > 0)
  const logged = all.flatMap((s) => s.rows.filter(isDone))

  const flat = useMemo(() => sections.flatMap((s) => s.open), [sections])
  const current = flat.find((r) => r.key === focusKey) ?? flat[0] ?? null

  const focusRow = useCallback((key: string | undefined) => {
    if (!key) return
    setFocusKey(key)
    requestAnimationFrame(() => rowRefs.current.get(key)?.focus({ preventScroll: false }))
  }, [])

  const log = useCallback(
    (row: Row, outcome: Outcome | 'done') => {
      const idx = flat.findIndex((r) => r.key === row.key)
      const next = flat[idx + 1] ?? flat[idx - 1]
      if (row.prep) onPrep(row.prep.id, true)
      else if (row.problem && outcome !== 'done') onLog(row.problem.id, outcome)
      if (next) focusRow(next.key)
      else setFocusKey(null)
    },
    [flat, focusRow, onLog, onPrep],
  )

  // Keyboard: j/k or arrows move, 1/2/3 log the current row, Enter/1 marks a prep item done.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return
      if (!current) return
      const idx = flat.findIndex((r) => r.key === current.key)
      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault()
        focusRow(flat[Math.min(idx + 1, flat.length - 1)]?.key)
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault()
        focusRow(flat[Math.max(idx - 1, 0)]?.key)
      } else if (current.kind === 'tonight' && (e.key === '1' || e.key === 'Enter')) {
        e.preventDefault()
        log(current, 'done')
      } else if (current.kind !== 'tonight' && ['1', '2', '3'].includes(e.key)) {
        e.preventDefault()
        log(current, OUTCOMES[Number(e.key) - 1].value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current, flat, focusRow, log])

  const remaining = flat.length
  const light = plan.day_type === 'light'
  const notes = dayNotes(plan)

  return (
    <div className="mx-auto flex max-w-[960px] flex-col">
      <PageHeader title="Today">
        <span className="num text-muted">{formatDay(plan.date)}</span>
        <span className="num text-muted">
          W{plan.plan_week} · Day {plan.plan_day}
        </span>
        <span className="ml-auto flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <Flame size={14} strokeWidth={1.5} className="text-accent" />
            Streak <span className="num font-medium text-accent">{plan.streak}</span>
          </span>
          {plan.day_type !== 'off' && (
            <label className="flex cursor-pointer select-none items-center gap-2 text-[13px] text-muted">
              <input
                type="checkbox"
                checked={light}
                disabled={dayTypeBusy}
                onChange={(e) => onLightDay(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--c-accent)]"
              />
              Light day
            </label>
          )}
        </span>
      </PageHeader>

      <div className="border-b border-border px-4 py-4 md:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div className="min-w-0">
            {plan.checkpoint ? (
              <>
                <p className="text-[22px] font-semibold leading-7">
                  <span className="text-muted">Goal: </span>
                  {plan.checkpoint.title}
                </p>
                <p className="text-[13px] text-muted">
                  <span className="num text-accent">{plan.checkpoint.days_left}</span> days left, due{' '}
                  <span className="num">{formatShort(plan.checkpoint.due_on)}</span>
                </p>
              </>
            ) : (
              <p className="text-[22px] font-semibold leading-7">All checkpoints met</p>
            )}
          </div>
          <p className="text-[13px] text-muted">
            <span className="num text-[22px] text-text">{remaining}</span> left today
            {plan.catch_up.size > 0 && (
              <>
                , <span className="num text-warning">{plan.catch_up.size}</span> catch-up for Fri night / Sat
              </>
            )}
          </p>
        </div>
        <WeekTicks done={plan.week.done_new} target={plan.week.target} />
        <p className="mt-1.5 text-[13px] text-muted">
          <span className="num text-text">{plan.week.done_new}</span> of <span className="num">{plan.week.target}</span> new
          problems this week
        </p>
      </div>

      {notes.map((n) => (
        <p key={n.text} className={`border-b border-border px-4 py-2 text-[13px] md:px-6 ${n.cls}`}>
          {n.text}
        </p>
      ))}
      {error && (
        <p role="alert" className="border-b border-border bg-danger/[0.07] px-4 py-2 text-[13px] text-danger md:px-6">
          Could not save: {error}
        </p>
      )}

      <div className="order-last md:order-none">{momentum}</div>

      {sections.map((s) => (
        <section key={s.kind} aria-labelledby={`h-${s.kind}`}>
          <h2 id={`h-${s.kind}`} className="flex h-10 items-end gap-2 px-4 pb-1.5 md:px-6">
            <span aria-hidden className={`mb-[5px] h-2 w-2 rounded-[2px] ${TONE[s.kind].bar}`} />
            <span className="text-[13px] font-semibold text-text">{TONE[s.kind].title}</span>
            <span className={`num text-[12px] ${TONE[s.kind].text}`}>{s.open.length}</span>
            <span className="ml-auto hidden text-[12px] font-normal text-muted sm:inline">{TONE[s.kind].hint}</span>
          </h2>
          <div className="border-y border-border">
            <AnimatePresence initial={false}>
              {s.open.map((row) => (
                <TodayRow
                  key={row.key}
                  row={row}
                  current={current?.key === row.key}
                  first={flat[0]?.key === row.key}
                  onFocus={() => setFocusKey(row.key)}
                  onLog={(o) => log(row, o)}
                  refCb={(el) => {
                    if (el) rowRefs.current.set(row.key, el)
                    else rowRefs.current.delete(row.key)
                  }}
                />
              ))}
            </AnimatePresence>
            {s.open.length === 0 && (
              <p className="px-4 py-2.5 text-[13px] text-muted md:px-6">{emptyText(s.kind, s.total)}</p>
            )}
          </div>
        </section>
      ))}

      {logged.length > 0 && (
        <section className="mt-6" aria-labelledby="h-logged">
          <h2 id="h-logged" className="px-4 pb-1.5 text-[13px] font-medium text-muted md:px-6">
            Logged today
          </h2>
          <ul className="border-y border-border">
            {logged.map((row) => {
              const title = row.problem?.title ?? row.prep!.title
              const attemptId = row.problem?.attempt_id
              return (
                <li
                  key={row.key}
                  className="flex h-9 items-center gap-3 border-b border-border px-4 text-[13px] last:border-b-0 md:px-6"
                >
                  <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${TONE[row.kind].bar}`} />
                  <span className="min-w-0 flex-1 truncate text-muted">{title}</span>
                  {row.problem?.outcome ? <OutcomeText value={row.problem.outcome} /> : <span className="text-success">Done</span>}
                  <button
                    type="button"
                    disabled={row.problem ? !attemptId : false}
                    onClick={() =>
                      row.prep ? onPrep(row.prep.id, false) : attemptId && onUndo(row.problem!.id, attemptId)
                    }
                    className="flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-muted hover:bg-surface-hover hover:text-text disabled:opacity-40"
                    aria-label={`Undo ${title}`}
                  >
                    <Undo2 size={14} strokeWidth={1.5} /> Undo
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {plan.trimmed.length > 0 && (
        <section className="mt-6" aria-labelledby="h-trimmed">
          <h2 id="h-trimmed" className="px-4 pb-1.5 text-[13px] font-medium text-muted md:px-6">
            Dropped from catch-up
          </h2>
          <ul className="border-y border-border">
            {plan.trimmed.map((t) => (
              <li key={t.title} className="flex h-9 items-center gap-3 border-b border-border px-4 text-[13px] last:border-b-0 md:px-6">
                <span className="min-w-0 flex-1 truncate text-muted line-through">{t.title}</span>
                <span className="text-muted">{t.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {remaining === 0 && plan.day_type !== 'off' && (
        <p className="px-4 py-6 text-muted md:px-6">Done for today. Close the app.</p>
      )}

      <p className="hidden px-6 py-6 text-[12px] text-muted md:block">
        <kbd>j</kbd> <kbd>k</kbd> move · <kbd>1</kbd> Clean · <kbd>2</kbd> Struggled · <kbd>3</kbd> Failed
      </p>
    </div>
  )
}

export function BeforeStart({ plan }: { plan: PrePlan }) {
  return (
    <div className="mx-auto max-w-[960px]">
      <PageHeader title="Today">
        <span className="num text-muted">{formatDay(plan.date)}</span>
      </PageHeader>
      <div className="border-b border-border px-4 py-4 md:px-6">
        <p className="font-medium">
          Plan starts {formatDay(plan.starts_on)}
          <span className="text-muted">
            {' · in '}
            <span className="num">{plan.days_to_start}</span> {plan.days_to_start === 1 ? 'day' : 'days'}
          </span>
        </p>
        <p className="mt-1 text-[13px] text-muted">
          <span className="num text-info">{plan.due_revisions}</span> revisions are due on day one. Nothing to log before then.
        </p>
      </div>
      <section aria-labelledby="h-first">
        <h2 id="h-first" className="flex h-10 items-end gap-2 px-4 pb-1.5 md:px-6">
          <span aria-hidden className="mb-[5px] h-2 w-2 rounded-[2px] bg-accent" />
          <span className="text-[13px] font-semibold text-text">First up</span>
        </h2>
        <ul className="border-y border-border">
          {plan.first_day.map((p) => (
            <li key={p.title} className="border-b border-border px-4 py-2.5 last:border-b-0 md:px-6">
              <div className="font-medium">{p.title}</div>
              <div className="flex gap-3 text-[13px] text-muted">
                <span>{p.topic}</span>
                <DifficultyText value={p.difficulty} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function dayNotes(plan: TodayPlan): { text: string; cls: string }[] {
  const notes: { text: string; cls: string }[] = []
  if (plan.message) notes.push({ text: plan.message, cls: 'text-warning' })
  if (plan.day_type === 'comeback')
    notes.push({ text: 'Comeback day: one easy win first, then the two most important new problems.', cls: 'bg-info/[0.07] text-info' })
  if (plan.day_type === 'light')
    notes.push({ text: 'Light day: a short list. One logged item keeps the streak.', cls: 'bg-warning/[0.07] text-warning' })
  if (plan.day_type === 'off') notes.push({ text: 'Off day. Nothing planned.', cls: 'text-muted' })
  if (plan.timed_set)
    notes.push({ text: 'Wednesday timed set: solve the new problems against the clock.', cls: 'bg-accent/[0.07] text-accent' })
  return notes
}

/** One tick per new problem in the week's target, filled as they are solved. */
function WeekTicks({ done, target }: { done: number; target: number }) {
  return (
    <div role="img" aria-label={`${done} of ${target} new problems this week`} className="mt-3 flex gap-[3px]">
      {Array.from({ length: target }, (_, i) => (
        <span key={i} className={`h-2.5 flex-1 rounded-[2px] ${i < done ? 'bg-accent' : 'bg-border'}`} />
      ))}
    </div>
  )
}

function emptyText(kind: RowKind, total: number) {
  if (total > 0) return 'All logged.'
  if (kind === 'revise') return 'No revisions due.'
  if (kind === 'tonight') return 'Nothing tonight.'
  return 'Nothing planned.'
}

// ------------------------------------------------------------------ row

function TodayRow({
  row,
  current,
  first,
  onFocus,
  onLog,
  refCb,
}: {
  row: Row
  current: boolean
  first: boolean
  onFocus: () => void
  onLog: (o: Outcome | 'done') => void
  refCb: (el: HTMLDivElement | null) => void
}) {
  const reduce = useReducedMotion()
  const p = row.problem
  const title = p?.title ?? row.prep!.title

  return (
    <motion.div
      ref={refCb}
      layout={reduce ? false : 'position'}
      initial={false}
      exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
      transition={base}
      tabIndex={0}
      onFocus={onFocus}
      data-current={current || undefined}
      className="group relative overflow-hidden border-b border-border outline-none last:border-b-0 focus-visible:outline-none"
      aria-label={title}
    >
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 w-0.5 transition-opacity duration-150 ${TONE[row.kind].bar} ${current ? 'opacity-100' : 'opacity-0 group-hover:opacity-40'}`}
      />
      <div
        className={`flex flex-col gap-2 px-4 transition-colors duration-150 sm:flex-row sm:items-center md:px-6 ${
          first ? 'py-4' : 'py-2.5'
        } ${current ? TONE[row.kind].tint : 'hover:bg-surface-hover'}`}
      >
        <div className="min-w-0 flex-1">
          {first && <div className={`text-[13px] font-medium ${TONE[row.kind].text}`}>Start here</div>}
          <div className={first ? 'text-[20px] font-semibold leading-7' : 'truncate font-medium'}>{title}</div>
          <div className="flex flex-wrap items-center gap-x-3 text-[13px] text-muted">
            {p ? (
              <>
                {p.easy_win && <span className="text-success">Easy win</span>}
                <span>{p.topic}</span>
                <DifficultyText value={p.difficulty} />
                {row.kind === 'revise' && <IntervalLadder step={p.interval_step} />}
                <SiteLinks links={p} size={15} tabIndex={-1} />
              </>
            ) : (
              <span className="text-prep">{row.prep!.track}</span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {row.kind === 'tonight' ? (
            <OutcomeButton label="Done" k="1" cls={DONE_CLS} onClick={() => onLog('done')} />
          ) : (
            OUTCOMES.map((o) => (
              <OutcomeButton key={o.value} label={o.label} k={o.key} cls={o.cls} onClick={() => onLog(o.value)} />
            ))
          )}
        </div>
      </div>
    </motion.div>
  )
}

function OutcomeButton({ label, k, cls, onClick }: { label: string; k: string; cls: string; onClick: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={onClick}
      className={`flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[6px] border bg-surface px-2.5 text-[13px] font-medium transition-colors duration-150 sm:flex-none ${cls}`}
    >
      {label}
      <span className="num hidden text-[11px] font-normal opacity-60 sm:inline">{k}</span>
    </button>
  )
}
