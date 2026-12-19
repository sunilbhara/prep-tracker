import { Check, Minus, X } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '../components/Layout'
import {
  type AutomationData,
  type JobSettings,
  type Suggestion,
  TASKS,
  type TaskName,
  type TaskRun,
  useAutomation,
  useDecideSuggestion,
  type JobSettingsPatch,
  useJobSettings,
  useSaveJobSettings,
  useSuggestions,
} from '../lib/data'
import { formatShort } from '../lib/plan'

const DAYS = 14

export function AutomationPage() {
  const auto = useAutomation(DAYS)
  const sugg = useSuggestions()
  const settings = useJobSettings()
  const decide = useDecideSuggestion()
  const save = useSaveJobSettings()
  if (auto.isPending || sugg.isPending)
    return (
      <div>
        <PageHeader title="Automation" />
        <p className="px-4 py-6 text-muted md:px-6">Loading runs</p>
      </div>
    )
  if (auto.isError || sugg.isError)
    return (
      <div>
        <PageHeader title="Automation" />
        <p className="px-4 py-6 text-danger md:px-6">Could not load runs: {(auto.error ?? sugg.error)?.message}</p>
      </div>
    )
  return (
    <AutomationView
      data={auto.data}
      suggestions={sugg.data}
      settings={settings.data ?? null}
      busy={decide.isPending}
      onDecide={(id, accept) => decide.mutate({ id, accept })}
      onSaveSettings={(patch) => save.mutateAsync(patch)}
    />
  )
}

type Cell = { state: 'ok' | 'error' | 'skipped' | 'missing' | 'not_due'; runs: TaskRun[] }

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** One cell per task and day. Latest run wins; a day with no run is missing, unless the task was not due. */
export function runGrid(data: AutomationData, days = DAYS) {
  const dates = Array.from({ length: days }, (_, i) => addDays(data.today, i - days + 1))
  const grid = new Map<string, Cell>()
  for (const t of TASKS) {
    for (const d of dates) {
      const runs = data.runs.filter((r) => r.task === t.task && r.date === d)
      const last = runs.at(-1)
      let state: Cell['state']
      if (last) state = last.status === 'error' ? 'error' : last.status === 'skipped' ? 'skipped' : 'ok'
      else if (notDue(t.task, d, data)) state = 'not_due'
      else state = 'missing'
      grid.set(`${t.task}|${d}`, { state, runs })
    }
  }
  return { dates, grid }
}

function notDue(task: TaskName, d: string, data: AutomationData) {
  // the job scan starts on its own date; every other task counts from the first day it reported
  if (task !== 'job_scan') {
    const first = data.first_runs?.[task]
    if (!first || d < first) return true
  }
  if (task === 'nightly_close') return d >= data.today // closes the day after
  if (task === 'weekly_coach' || task === 'solution_notes') return new Date(`${d}T00:00:00Z`).getUTCDay() !== 0
  if (task === 'job_scan') return !data.scan_from || d < data.scan_from || d >= data.today // today: shown once it reports
  if (task === 'nudge') return d >= data.today // runs at 21:30
  return d > data.today
}

const CELL: Record<Cell['state'], { icon: React.ReactNode; cls: string; label: string }> = {
  ok: { icon: <Check size={14} strokeWidth={2} />, cls: 'rounded-[6px] bg-success/15 text-success', label: 'ran' },
  skipped: { icon: <Minus size={14} strokeWidth={2} />, cls: 'rounded-[6px] bg-border/60 text-muted', label: 'ran, nothing to send' },
  error: { icon: <X size={14} strokeWidth={2} />, cls: 'rounded-[6px] bg-danger/15 text-danger', label: 'failed' },
  missing: { icon: <X size={14} strokeWidth={2} />, cls: 'rounded-[6px] bg-warning/15 text-warning', label: 'did not run' },
  not_due: { icon: <span className="block h-1 w-1 rounded-full bg-border" />, cls: '', label: 'not due or not set up yet' },
}

export interface AutomationViewProps {
  data: AutomationData
  suggestions: Suggestion[]
  settings: JobSettings | null
  busy?: boolean
  onDecide: (id: string, accept: boolean) => void
  onSaveSettings?: (patch: JobSettingsPatch) => Promise<unknown>
}

export function AutomationView({ data, suggestions, settings, busy, onDecide, onSaveSettings }: AutomationViewProps) {
  const { dates, grid } = runGrid(data)
  const problems = [...grid.values()].filter((c) => c.state === 'error' || c.state === 'missing').length
  const open = suggestions.filter((s) => s.status === 'proposed')
  const decided = suggestions.filter((s) => s.status !== 'proposed').slice(0, 6)
  const errors = data.runs.filter((r) => r.status === 'error').slice(-5).reverse()
  const notSetUp = TASKS.filter((t) => (t.task === 'job_scan' ? !data.scan_from : !data.first_runs?.[t.task])).length

  return (
    <div className="pb-8">
      <PageHeader title="Automation">
        <span className={`text-[13px] ${problems ? 'text-warning' : 'text-muted'}`}>
          {problems ? (
            <>
              <span className="num">{problems}</span> missed or failed in {DAYS} days
            </>
          ) : notSetUp === TASKS.length ? (
            'No task has reported yet'
          ) : (
            'Everything ran'
          )}
          {notSetUp > 0 && notSetUp < TASKS.length && (
            <>
              {' '}
              · <span className="num">{notSetUp}</span> not set up yet
            </>
          )}
        </span>
      </PageHeader>

      <Section title={`Last ${DAYS} days`}>
        <div className="overflow-x-auto px-4 md:px-6">
          <table className="text-[12px]">
            <thead>
              <tr className="text-muted">
                <th className="pr-4 text-left font-normal"> </th>
                {dates.map((d, i) => (
                  <th key={d} className={`${i < dates.length - 7 ? 'hidden sm:table-cell ' : ''}num w-8 px-0.5 text-center font-normal ${d === data.today ? 'text-accent' : ''}`}>
                    {d.slice(8)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TASKS.map((t) => (
                <tr key={t.task} className="border-t border-border">
                  <th scope="row" className="h-8 whitespace-nowrap pr-4 text-left text-[13px] font-normal">
                    {t.label}
                  </th>
                  {dates.map((d, i) => {
                    const c = grid.get(`${t.task}|${d}`)!
                    const v = CELL[c.state]
                    const msg = c.runs.at(-1)?.message
                    return (
                      <td key={d} className={`text-center ${i < dates.length - 7 ? 'hidden sm:table-cell' : ''}`}>
                        <span
                          role="img"
                          aria-label={`${t.label}, ${formatShort(d)}: ${v.label}${msg ? `. ${msg}` : ''}`}
                          title={`${formatShort(d)}: ${v.label}${msg ? `\n${msg}` : ''}`}
                          className={`inline-flex h-6 w-6 items-center justify-center ${v.cls}`}
                        >
                          {v.icon}
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 flex flex-wrap gap-x-4 text-[12px] text-muted">
            <span className="text-success">Ran</span>
            <span>Dash: ran, nothing to send</span>
            <span className="text-warning">Did not run</span>
            <span className="text-danger">Failed</span>
            <span>Hover a mark for the message</span>
          </p>
        </div>
        {errors.length > 0 && (
          <ul className="mt-3 px-4 text-[13px] md:px-6">
            {errors.map((r) => (
              <li key={r.at} className="flex gap-3 border-t border-border py-1.5">
                <span className="num shrink-0 text-muted">{formatShort(r.date)}</span>
                <span className="shrink-0">{TASKS.find((t) => t.task === r.task)?.label}</span>
                <span className="min-w-0 text-danger">{r.message}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Weekly coach">
        <div className="px-4 md:px-6">
          {open.length === 0 && (
            <p className="text-[13px] text-muted">
              No suggestions waiting. Every Sunday the coach reads your Struggled and Failed history and the job analytics, and proposes
              changes here. Nothing changes until you accept.
            </p>
          )}
          <ul>
            {open.map((s) => (
              <li key={s.id} className="border-b border-border py-2.5 text-[13px] last:border-b-0">
                <p className="font-medium">{s.title}</p>
                {s.body && <p className="mt-0.5 text-muted">{s.body}</p>}
                <p className="mt-0.5 text-[12px] text-muted">{effect(s)}</p>
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onDecide(s.id, true)}
                    className="h-8 rounded-[6px] bg-accent px-3 font-medium text-bg hover:opacity-90 disabled:opacity-50"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onDecide(s.id, false)}
                    className="h-8 rounded-[6px] px-2 text-muted hover:text-text disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {decided.length > 0 && (
            <ul className="mt-2 text-[12px] text-muted">
              {decided.map((s) => (
                <li key={s.id} className="flex gap-2 py-0.5">
                  <span className={s.status === 'accepted' ? 'text-success' : ''}>{s.status === 'accepted' ? 'Accepted' : 'Dismissed'}</span>
                  <span className="truncate">{s.title}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Section>

      <Section title="Schedules">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[12px] text-muted">
              <th className="px-4 py-1 font-normal md:pl-6">Task</th>
              <th className="px-2 py-1 font-normal">When (IST)</th>
              <th className="px-2 py-1 font-normal">Runs in</th>
              <th className="px-4 py-1 font-normal md:pr-6">Last run</th>
            </tr>
          </thead>
          <tbody>
            {TASKS.map((t) => {
              const last = data.runs.filter((r) => r.task === t.task).at(-1)
              return (
                <tr key={t.task} className="border-t border-border">
                  <td className="h-8 px-4 md:pl-6">{t.label}</td>
                  <td className="num px-2 text-muted">{t.when}</td>
                  <td className="px-2 text-muted">{t.where}</td>
                  <td className="px-4 text-muted md:pr-6">
                    {last ? (
                      <>
                        <span className={last.status === 'error' ? 'text-danger' : 'text-text'}>{last.status}</span>{' '}
                        <span className="num">{formatShort(last.date)}</span>
                      </>
                    ) : (
                      'never'
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {data.cron && (
          <p className="px-4 pt-2 text-[12px] text-muted md:px-6">
            Database job: {data.cron.active ? 'active' : 'paused'}, last run{' '}
            {data.cron.last_run ? `${new Date(data.cron.last_run).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}` : 'never'}
            {data.cron.last_status ? ` (${data.cron.last_status})` : ''}.
          </p>
        )}
      </Section>

      {settings && (
        <Section title="Job scan settings">
          <dl className="grid gap-x-6 gap-y-1 px-4 text-[13px] sm:grid-cols-[180px_1fr] md:px-6">
            <dt className="text-muted">Runs from</dt>
            <dd>{settings.scan_from ? formatShort(settings.scan_from) : 'Not started'}</dd>
            <dt className="text-muted">Experience</dt>
            <dd>
              <span className="num">{settings.experience_years}</span> years; skip postings asking for more than{' '}
              <span className="num">{settings.max_years_required}</span>
            </dd>
            <dt className="text-muted">Pay floor</dt>
            <dd>
              <NumberField
                label="Pay floor in LPA"
                value={settings.min_ctc_lpa}
                onSave={(v) => onSaveSettings?.({ min_ctc_lpa: v })}
              />{' '}
              <span className="text-muted">LPA, checked only when a posting shows pay. Stored in your account, not in the code.</span>
            </dd>
            <dt className="text-muted">Daily target</dt>
            <dd>
              <NumberField label="Jobs to shortlist a day" value={settings.daily_target} onSave={(v) => (v ? onSaveSettings?.({ daily_target: v }) : undefined)} />{' '}
              <span className="text-muted">jobs shortlisted a day</span>
            </dd>
            <dt className="text-muted">Where</dt>
            <dd>{settings.locations}</dd>
            <dt className="text-muted">Titles</dt>
            <dd>{settings.titles.join(', ')}</dd>
            <dt className="text-muted">Match weights</dt>
            <dd className="num">
              {Object.entries(settings.weights)
                .map(([k, v]) => `${k} ${v}`)
                .join(' · ')}
            </dd>
          </dl>
          {settings.answers && Object.keys(settings.answers).length > 0 && (
            <>
              <h3 className="mt-4 px-4 text-[13px] font-medium text-muted md:px-6">Standard answers</h3>
              <dl className="mt-1 grid gap-x-6 gap-y-1 px-4 text-[13px] sm:grid-cols-[180px_1fr] md:px-6">
                {Object.entries(settings.answers).map(([q, a]) => (
                  <div key={q} className="contents">
                    <dt className="text-muted">{q}</dt>
                    <dd>{a}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </Section>
      )}
    </div>
  )
}

/** A number saved on blur or Enter, with a short status after it. */
function NumberField({
  label,
  value,
  onSave,
}: {
  label: string
  value: number | null
  onSave: (v: number | null) => Promise<unknown> | undefined
}) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const commit = async (raw: string) => {
    const v = raw === '' ? null : Number(raw)
    if (v === value) return
    const pending = onSave(v)
    if (!pending) return
    setState('saving')
    try {
      await pending
      setState('saved')
    } catch {
      setState('error')
    }
  }
  return (
    <>
      <input
        type="number"
        min={0}
        aria-label={label}
        defaultValue={value ?? ''}
        key={value ?? 'none'}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        className="num h-8 w-16 rounded-[6px] border border-border bg-surface px-2 text-[13px]"
      />
      {state !== 'idle' && (
        <span role="status" className={`ml-2 text-[12px] ${state === 'error' ? 'text-danger' : 'text-muted'}`}>
          {state === 'saving' ? 'Saving' : state === 'saved' ? 'Saved' : 'Not saved. Try again.'}
        </span>
      )}
    </>
  )
}

function effect(s: Suggestion): string {
  if (s.kind === 'revision_boost') {
    const n = Array.isArray(s.payload.problem_ids) ? s.payload.problem_ids.length : 0
    return `Accepting brings ${n} weak problem${n === 1 ? '' : 's'} into tomorrow's revisions.`
  }
  if (s.kind === 'match_weights') return 'Accepting changes how the job scan scores matches from its next run.'
  return 'For information.'
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="border-b border-border pb-4">
      <h2 className="flex h-9 items-center px-4 text-[13px] font-medium text-muted md:px-6">{title}</h2>
      {children}
    </section>
  )
}
