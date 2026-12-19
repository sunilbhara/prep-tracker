import { AnimatePresence } from 'framer-motion'
import { Plus } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/Layout'
import { CompanyLogo } from '../components/CompanyLogo'
import { Panel } from '../components/Panel'
import { AppAnalytics } from '../components/AppAnalytics'
import {
  type Application,
  type ApplicationDraft,
  CLOSED_REASONS,
  type ClosedReason,
  type EntryType,
  type Resume,
  STAGES,
  type Stage,
  todayIST,
  useApplications,
  useDeleteApplication,
  useResumes,
  useSaveApplication,
} from '../lib/data'
import { formatShort } from '../lib/plan'

const STAGE_TEXT: Record<Stage, string> = {
  Shortlisted: 'text-muted',
  Applied: 'text-info',
  OA: 'text-warning',
  Interviewing: 'text-accent',
  Offer: 'text-success',
  Closed: 'text-muted',
}

const EMPTY: ApplicationDraft = {
  company: '',
  role: null,
  source: null,
  contact: null,
  stage: 'Applied',
  applied_on: null,
  next_step: null,
  next_step_on: null,
  notes: null,
  entry_type: 'manual',
  job_url: null,
  location: null,
  match_score: null,
  match_notes: null,
  referral: false,
  resume_version: null,
  closed_reason: null,
  relevance_note: null,
  company_id: null,
  resume_id: null,
}

// ------------------------------------------------------------------ container

export function ApplicationsPage() {
  const apps = useApplications()
  const resumes = useResumes()
  const save = useSaveApplication()
  const del = useDeleteApplication()

  if (apps.isPending || apps.isError) {
    return (
      <div>
        <PageHeader title="Applications" />
        {apps.isPending ? (
          <p className="px-4 py-6 text-muted md:px-6">Loading applications</p>
        ) : (
          <div className="px-4 py-6 md:px-6">
            <p className="text-danger">Could not load applications: {apps.error.message}</p>
            <button type="button" onClick={() => apps.refetch()} className="mt-2 text-[13px] text-info hover:underline">
              Try again
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <ApplicationsView
      apps={apps.data}
      resumes={resumes.data ?? []}
      today={todayIST()}
      onSave={(id, draft) => save.mutateAsync({ id, draft })}
      onDelete={(id) => del.mutateAsync(id)}
    />
  )
}

// ------------------------------------------------------------------ view

export interface ApplicationsViewProps {
  apps: Application[]
  resumes?: Resume[]
  today: string
  onSave: (id: string | undefined, draft: ApplicationDraft) => Promise<unknown>
  onDelete: (id: string) => Promise<unknown>
}

type Due = 'overdue' | 'today' | 'later'
const dueOf = (date: string, today: string): Due => (date < today ? 'overdue' : date === today ? 'today' : 'later')

export function ApplicationsView({ apps, resumes = [], today, onSave, onDelete }: ApplicationsViewProps) {
  // null: closed, 'new': creating, otherwise the id being edited
  const [editing, setEditing] = useState<string | null>(null)
  const [view, setView] = useState<'board' | 'analytics'>('board')
  const [entry, setEntry] = useState<'all' | EntryType>('all')
  const shown = entry === 'all' ? apps : apps.filter((a) => a.entry_type === entry)
  const current = editing && editing !== 'new' ? (apps.find((a) => a.id === editing) ?? null) : null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const inField = (e.target as HTMLElement).closest('input, textarea, select')
      if (e.key === 'Escape' && !inField) setEditing(null)
      if (e.key === 'n' && !inField) {
        e.preventDefault()
        setEditing('new')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const active = apps.filter((a) => a.stage !== 'Closed' && a.stage !== 'Shortlisted').length
  const dueSoon = apps.filter((a) => a.stage !== 'Closed' && a.next_step_on && a.next_step_on <= today).length

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Applications">
        <span className="text-[13px] text-muted">
          <span className="num text-text">{active}</span> active
        </span>
        {dueSoon > 0 && (
          <span className="text-[13px] text-warning">
            <span className="num">{dueSoon}</span> next {dueSoon === 1 ? 'step' : 'steps'} due
          </span>
        )}
        <div role="tablist" aria-label="View" className="flex h-8 items-stretch gap-3 text-[13px]">
          {(['board', 'analytics'] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`border-b-2 px-0.5 ${view === v ? 'border-accent text-text' : 'border-transparent text-muted hover:text-text'}`}
            >
              {v === 'board' ? 'Board' : 'Analytics'}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-[13px] text-muted">
          <span className="sr-only">Entry type</span>
          <select
            value={entry}
            onChange={(e) => setEntry(e.target.value as 'all' | EntryType)}
            className="h-8 rounded-[6px] border border-border bg-bg px-1.5 text-[13px] text-text focus:border-accent focus:outline-none"
          >
            <option value="all">All entries</option>
            <option value="manual">Manual</option>
            <option value="automated">Automated</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="ml-auto flex h-8 items-center gap-1.5 rounded-[6px] border border-accent/40 px-2 text-[13px] text-accent hover:bg-accent/10"
        >
          <Plus size={14} strokeWidth={1.5} />
          New
          <kbd className="hidden md:inline">n</kbd>
        </button>
      </PageHeader>

      {view === 'board' && (
        <nav aria-label="Jump to stage" className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto border-b border-border px-4 py-2 md:hidden">
          {STAGES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => document.getElementById(`stage-${s}`)?.scrollIntoView({ block: 'start' })}
              className={`h-9 shrink-0 rounded-full border border-border bg-surface px-3 text-[13px] ${STAGE_TEXT[s]}`}
            >
              {s} <span className="num text-muted">{shown.filter((a) => a.stage === s).length}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="flex min-h-0 flex-1">
        {view === 'analytics' ? (
          <AppAnalytics apps={shown} today={today} />
        ) : (
          <div className="grid min-w-0 flex-1 auto-rows-min grid-cols-1 overflow-auto md:grid-cols-3 md:divide-x md:divide-border xl:grid-cols-6">
            {STAGES.map((stage) => {
              const rows = shown.filter((a) => a.stage === stage)
              return (
                <section key={stage} id={`stage-${stage}`} aria-label={stage} className="min-w-0 md:min-h-full">
                  <h2 className="sticky top-0 z-10 flex h-8 items-center gap-2 border-b border-border bg-surface px-4 text-[13px] font-medium">
                    <span className={STAGE_TEXT[stage]}>{stage}</span>
                    <span className="num font-normal text-muted">{rows.length}</span>
                  </h2>
                  <ul className="flex flex-col gap-2 p-2">
                    {rows.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => setEditing(a.id)}
                          className={`block w-full rounded-[10px] border bg-surface p-3 text-left text-[13px] transition-colors duration-150 hover:bg-surface-hover ${
                            editing === a.id ? 'border-accent' : 'border-border'
                          }`}
                        >
                          <span className="mb-1.5 flex items-center gap-2">
                            <CompanyLogo name={a.company} />
                            <span className={`min-w-0 flex-1 truncate text-[14px] font-medium ${stage === 'Closed' ? 'text-muted' : ''}`}>
                              {a.company}
                            </span>
                          </span>
                          {a.role && <span className="line-clamp-2 text-muted">{a.role}</span>}
                          <Meta app={a} />
                          <NextStep app={a} today={today} />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {rows.length === 0 && (
                    <p className="m-2 rounded-[10px] border border-dashed border-border px-3 py-4 text-center text-[13px] text-muted">
                      None
                    </p>
                  )}
                </section>
              )
            })}
          </div>
        )}

        <AnimatePresence>
          {editing && (
            <ApplicationForm
              key={editing}
              app={current}
              resumes={resumes}
              today={today}
              onSave={async (draft) => {
                await onSave(current?.id, draft)
                setEditing(null)
              }}
              onDelete={
                current
                  ? async () => {
                      await onDelete(current.id)
                      setEditing(null)
                    }
                  : undefined
              }
              onClose={() => setEditing(null)}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Meta({ app: a }: { app: Application }) {
  const parts = [
    a.entry_type === 'automated' ? 'Automated' : null,
    a.match_score !== null ? `${a.match_score} match` : null,
    a.referral ? 'Referral' : null,
    a.stage === 'Closed' ? a.closed_reason : null,
  ].filter(Boolean)
  if (!parts.length) return null
  return <span className="mt-0.5 block truncate text-[12px] text-muted">{parts.join(' · ')}</span>
}

function NextStep({ app: a, today }: { app: Application; today: string }) {
  if (!a.next_step && !a.next_step_on) return null
  const due = a.next_step_on && a.stage !== 'Closed' ? dueOf(a.next_step_on, today) : null
  const cls = due === 'overdue' ? 'text-danger' : due === 'today' ? 'text-warning' : 'text-muted'
  return (
    <span className="mt-0.5 flex items-baseline gap-2 text-[12px]">
      {a.next_step_on && (
        <span className={`num shrink-0 ${cls}`}>
          {formatShort(a.next_step_on)}
          {due === 'overdue' && <span className="sr-only"> overdue</span>}
        </span>
      )}
      {a.next_step && <span className="truncate text-muted">{a.next_step}</span>}
    </span>
  )
}

// ------------------------------------------------------------------ form

const clean = (v: string) => (v.trim() === '' ? null : v.trim())

function ApplicationForm({
  app,
  resumes,
  today,
  onSave,
  onDelete,
  onClose,
}: {
  app: Application | null
  resumes: Resume[]
  today: string
  onSave: (draft: ApplicationDraft) => Promise<void>
  onDelete?: () => Promise<void>
  onClose: () => void
}) {
  const [draft, setDraft] = useState<ApplicationDraft>(() => {
    if (!app) return { ...EMPTY, applied_on: today }
    const { id: _id, oa_on: _oa, interview_on: _int, offer_on: _offer, closed_on: _closed, ...rest } = app
    return rest
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const notRelevant = draft.stage === 'Closed' && draft.closed_reason === 'Not relevant'

  const set = <K extends keyof ApplicationDraft>(k: K, v: ApplicationDraft[K]) => setDraft((d) => ({ ...d, [k]: v }))

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.company.trim()) {
      setError('Company is required.')
      return
    }
    if (notRelevant && !draft.relevance_note?.trim()) {
      setError('Say why this job is not relevant.')
      return
    }
    const out: ApplicationDraft = {
      ...draft,
      company: draft.company.trim(),
      role: clean(draft.role ?? ''),
      source: clean(draft.source ?? ''),
      contact: clean(draft.contact ?? ''),
      next_step: clean(draft.next_step ?? ''),
      notes: clean(draft.notes ?? ''),
      job_url: clean(draft.job_url ?? ''),
      location: clean(draft.location ?? ''),
      match_notes: clean(draft.match_notes ?? ''),
      resume_version: clean(draft.resume_version ?? ''),
      closed_reason: draft.stage === 'Closed' ? draft.closed_reason : null,
      relevance_note: notRelevant ? clean(draft.relevance_note ?? '') : null,
      applied_on: draft.stage === 'Shortlisted' ? null : draft.applied_on || null,
      next_step_on: draft.next_step_on || null,
    }
    run(() => onSave(out))
  }

  return (
    <Panel label="Application" title={app ? app.company : 'New application'} onClose={onClose}>
      <form onSubmit={submit} className="@container flex flex-col gap-3 px-4 py-3 text-[13px]">
        {app && (
          <div className="flex flex-wrap items-center gap-3">
            {app.job_url && /^https?:\/\//.test(app.job_url) && (
              <a href={app.job_url} target="_blank" rel="noreferrer" className="text-info hover:underline">
                Open job
              </a>
            )}
            <Link
              to={`/messages?${new URLSearchParams({ company: app.company, role: app.role ?? '', job: app.job_url ?? '' })}`}
              className="text-info hover:underline"
            >
              Draft a message
            </Link>
          </div>
        )}
        {app && !notRelevant && (
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, stage: 'Closed', closed_reason: 'Not relevant' }))}
            className="h-8 self-start rounded-[6px] border border-border px-2 text-muted hover:border-danger/50 hover:text-danger"
          >
            Not relevant
          </button>
        )}
        {notRelevant && (
          <Field label="Why not relevant">
            {(id) => (
              <textarea
                id={id}
                autoFocus
                rows={3}
                value={draft.relevance_note ?? ''}
                onChange={(e) => set('relevance_note', e.target.value)}
                placeholder="What does not match your profile. The job scan learns from this."
                className={`${INPUT} h-auto resize-y py-1.5`}
              />
            )}
          </Field>
        )}
        <div className="grid items-start gap-3 @2xl:grid-cols-2 @2xl:gap-6">
        <div className="flex min-w-0 flex-col gap-3">
        <Field label="Company">
          {(id) => (
            <input
              id={id}
              autoFocus={!app}
              value={draft.company}
              onChange={(e) => set('company', e.target.value)}
              className={INPUT}
            />
          )}
        </Field>
        <Field label="Role">
          {(id) => <input id={id} value={draft.role ?? ''} onChange={(e) => set('role', e.target.value)} className={INPUT} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Entry">
            {(id) => (
              <select
                id={id}
                value={draft.entry_type}
                onChange={(e) => set('entry_type', e.target.value as EntryType)}
                className={INPUT}
              >
                <option value="manual">Manual</option>
                <option value="automated">Automated</option>
              </select>
            )}
          </Field>
          <Field label="Location">
            {(id) => (
              <input
                id={id}
                value={draft.location ?? ''}
                onChange={(e) => set('location', e.target.value)}
                placeholder="Bengaluru, Remote"
                className={INPUT}
              />
            )}
          </Field>
        </div>
        <Field label="Job link">
          {(id) => (
            <input
              id={id}
              type="url"
              value={draft.job_url ?? ''}
              onChange={(e) => set('job_url', e.target.value)}
              placeholder="https://"
              className={INPUT}
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Stage">
            {(id) => (
              <select id={id} value={draft.stage} onChange={(e) => set('stage', e.target.value as Stage)} className={INPUT}>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Applied on">
            {(id) => (
              <input
                id={id}
                type="date"
                value={draft.applied_on ?? ''}
                onChange={(e) => set('applied_on', e.target.value)}
                className={`${INPUT} num`}
              />
            )}
          </Field>
        </div>
        <div className="grid grid-cols-[1fr_140px] gap-3">
          <Field label="Next step">
            {(id) => (
              <input
                id={id}
                value={draft.next_step ?? ''}
                onChange={(e) => set('next_step', e.target.value)}
                placeholder="Follow up with recruiter"
                className={INPUT}
              />
            )}
          </Field>
          <Field label="Next step on">
            {(id) => (
              <input
                id={id}
                type="date"
                value={draft.next_step_on ?? ''}
                onChange={(e) => set('next_step_on', e.target.value)}
                className={`${INPUT} num`}
              />
            )}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Source">
            {(id) => (
              <input
                id={id}
                value={draft.source ?? ''}
                onChange={(e) => set('source', e.target.value)}
                placeholder="Referral, LinkedIn"
                className={INPUT}
              />
            )}
          </Field>
          <Field label="Contact">
            {(id) => (
              <input id={id} value={draft.contact ?? ''} onChange={(e) => set('contact', e.target.value)} className={INPUT} />
            )}
          </Field>
        </div>
        <div className="grid grid-cols-[100px_1fr] gap-3">
          <Field label="Match score">
            {(id) => (
              <input
                id={id}
                type="number"
                min={0}
                max={100}
                value={draft.match_score ?? ''}
                onChange={(e) =>
                  set('match_score', e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value))))
                }
                className={`${INPUT} num`}
              />
            )}
          </Field>
          <Field label="Resume">
            {(id) => (
              <select
                id={id}
                value={draft.resume_id ?? ''}
                onChange={(e) => {
                  const r = resumes.find((x) => x.id === e.target.value)
                  setDraft((d) => ({ ...d, resume_id: r?.id ?? null, resume_version: r?.name ?? null }))
                }}
                className={INPUT}
              >
                <option value="">{draft.resume_version && !draft.resume_id ? draft.resume_version : 'None'}</option>
                {resumes
                  .filter((r) => r.status !== 'retired' || r.id === draft.resume_id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
            )}
          </Field>
        </div>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={draft.referral}
            onChange={(e) => set('referral', e.target.checked)}
            className="accent-[var(--c-accent)]"
          />
          Applied through a referral
        </label>
        {draft.stage === 'Closed' && (
          <Field label="Closed because">
            {(id) => (
              <select
                id={id}
                value={draft.closed_reason ?? ''}
                onChange={(e) => set('closed_reason', (e.target.value || null) as ClosedReason | null)}
                className={INPUT}
              >
                <option value="">Not given</option>
                {CLOSED_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
        <Field label="Why it matches">
          {(id) => (
            <textarea
              id={id}
              rows={3}
              value={draft.match_notes ?? ''}
              onChange={(e) => set('match_notes', e.target.value)}
              className={`${INPUT} field-sizing-content h-auto max-h-[60vh] min-h-20 resize-y py-1.5 leading-relaxed`}
            />
          )}
        </Field>
        <Field label="Notes">
          {(id) => (
            <textarea
              id={id}
              rows={8}
              value={draft.notes ?? ''}
              onChange={(e) => set('notes', e.target.value)}
              className={`${INPUT} field-sizing-content h-auto max-h-[60vh] min-h-20 resize-y py-1.5 leading-relaxed`}
            />
          )}
        </Field>
        </div>
        </div>

        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={busy}
            className="h-8 rounded-[6px] bg-accent px-3 font-medium text-bg hover:opacity-90 disabled:opacity-50"
          >
            {app ? 'Save' : 'Add application'}
          </button>
          <button type="button" onClick={onClose} className="h-8 rounded-[6px] px-2 text-muted hover:text-text">
            Cancel
          </button>
          {onDelete &&
            (confirmDelete ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(onDelete)}
                className="ml-auto h-8 rounded-[6px] border border-danger/50 px-2 text-danger hover:bg-danger/10"
              >
                Confirm delete
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="ml-auto h-8 px-2 text-muted hover:text-danger"
              >
                Delete
              </button>
            ))}
        </div>
      </form>
    </Panel>
  )
}

const INPUT =
  'h-8 w-full rounded-[6px] border border-border bg-bg px-2 text-[13px] placeholder:text-muted focus:border-accent focus:outline-none'

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-[12px] text-muted">
        {label}
      </label>
      {children(id)}
    </div>
  )
}
