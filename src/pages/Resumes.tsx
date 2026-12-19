import { AnimatePresence } from 'framer-motion'
import { ExternalLink, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { PageHeader } from '../components/Layout'
import { Panel } from '../components/Panel'
import {
  type Application,
  type Resume,
  type ResumeDraft,
  useApplications,
  useDeleteResume,
  useResumes,
  useSaveResume,
} from '../lib/data'
import { formatShort } from '../lib/plan'

const STATUS_TEXT: Record<Resume['status'], string> = { draft: 'text-warning', approved: 'text-success', retired: 'text-muted' }
const EMPTY: ResumeDraft = { name: '', kind: 'tailored', target: null, overleaf_url: null, pdf_url: null, changes: null, status: 'draft' }

export function ResumesPage() {
  const resumes = useResumes()
  const apps = useApplications()
  const save = useSaveResume()
  const del = useDeleteResume()
  if (resumes.isPending || apps.isPending)
    return (
      <div>
        <PageHeader title="Resumes" />
        <p className="px-4 py-6 text-muted md:px-6">Loading resumes</p>
      </div>
    )
  if (resumes.isError || apps.isError)
    return (
      <div>
        <PageHeader title="Resumes" />
        <p className="px-4 py-6 text-danger md:px-6">Could not load resumes: {(resumes.error ?? apps.error)?.message}</p>
      </div>
    )
  return (
    <ResumesView
      resumes={resumes.data}
      apps={apps.data}
      onSave={(id, draft) => save.mutateAsync({ id, draft })}
      onDelete={(id) => del.mutateAsync(id)}
    />
  )
}

export interface ResumesViewProps {
  resumes: Resume[]
  apps: Application[]
  onSave: (id: string | undefined, draft: ResumeDraft) => Promise<unknown>
  onDelete: (id: string) => Promise<unknown>
}

/** Usage per resume: applications sent with it and interviews they got. */
export function resumeUsage(apps: Application[]) {
  const m = new Map<string, { sent: number; interviews: number }>()
  for (const a of apps) {
    if (!a.resume_id || a.stage === 'Shortlisted' || a.closed_reason === 'Not relevant') continue
    const u = m.get(a.resume_id) ?? { sent: 0, interviews: 0 }
    u.sent += 1
    if (a.interview_on || a.offer_on || a.stage === 'Interviewing' || a.stage === 'Offer') u.interviews += 1
    m.set(a.resume_id, u)
  }
  return m
}

export function ResumesView({ resumes, apps, onSave, onDelete }: ResumesViewProps) {
  const [editing, setEditing] = useState<string | null>(null)
  const current = editing && editing !== 'new' ? (resumes.find((r) => r.id === editing) ?? null) : null
  const usage = resumeUsage(apps)
  const drafts = resumes.filter((r) => r.status === 'draft').length

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Resumes">
        {drafts > 0 && (
          <span className="text-[13px] text-warning">
            <span className="num">{drafts}</span> to review
          </span>
        )}
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="ml-auto flex h-7 items-center gap-1.5 rounded-[4px] border border-accent/40 px-2 text-[13px] text-accent hover:bg-accent/10"
        >
          <Plus size={14} strokeWidth={1.5} />
          Add resume
        </button>
      </PageHeader>
      <p className="border-b border-border px-4 py-2 text-[13px] text-muted md:px-6">
        The master lives in Overleaf. Each tailored version is a copy made for one role: open it, check it, download the PDF and attach it.
        Mark it Approved once checked.
      </p>

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-surface text-left text-[12px] text-muted">
              <tr className="border-b border-border">
                <th className="h-8 px-4 font-normal md:pl-6">Resume</th>
                <th className="hidden px-2 font-normal md:table-cell">Made for</th>
                <th className="px-2 font-normal">Status</th>
                <th className="px-2 text-right font-normal">Sent</th>
                <th className="px-2 text-right font-normal">Interviews</th>
                <th className="px-4 font-normal md:pr-6">Open</th>
              </tr>
            </thead>
            <tbody>
              {resumes.map((r) => {
                const u = usage.get(r.id)
                return (
                  <tr
                    key={r.id}
                    onClick={() => setEditing(r.id)}
                    className={`cursor-pointer border-b border-border hover:bg-surface-hover ${editing === r.id ? 'bg-surface-hover' : ''}`}
                  >
                    <td className="h-9 px-4 md:pl-6">
                      <span className="font-medium">{r.name}</span>
                      {r.kind === 'master' && <span className="ml-1.5 text-[12px] text-accent">Master</span>}
                      <span className="num ml-1.5 text-[12px] text-muted">{formatShort(r.created_at.slice(0, 10))}</span>
                    </td>
                    <td className="hidden max-w-60 truncate px-2 text-muted md:table-cell">{r.target ?? '-'}</td>
                    <td className={`px-2 capitalize ${STATUS_TEXT[r.status]}`}>{r.status}</td>
                    <td className="num px-2 text-right">{u?.sent ?? '-'}</td>
                    <td className={`num px-2 text-right ${u?.interviews ? 'text-accent' : ''}`}>{u?.interviews ?? '-'}</td>
                    <td className="px-4 md:pr-6" onClick={(e) => e.stopPropagation()}>
                      <span className="flex gap-3 text-[12px]">
                        {r.overleaf_url && <OpenLink href={r.overleaf_url}>Overleaf</OpenLink>}
                        {r.pdf_url && <OpenLink href={r.pdf_url}>PDF</OpenLink>}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {resumes.length === 0 && (
            <p className="px-4 py-6 text-muted md:px-6">No resumes yet. Add the master first: its Overleaf link and a short name.</p>
          )}
        </div>

        <AnimatePresence>
          {editing && (
            <ResumeForm
              key={editing}
              resume={current}
              onClose={() => setEditing(null)}
              onSave={async (d) => {
                await onSave(current?.id, d)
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
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function OpenLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-info hover:underline">
      {children}
      <ExternalLink size={11} strokeWidth={1.5} />
    </a>
  )
}

const INPUT =
  'h-7 w-full rounded-[4px] border border-border bg-bg px-2 text-[13px] placeholder:text-muted focus:border-accent focus:outline-none'
const clean = (v: string | null) => (v && v.trim() ? v.trim() : null)

function ResumeForm({
  resume,
  onSave,
  onDelete,
  onClose,
}: {
  resume: Resume | null
  onSave: (d: ResumeDraft) => Promise<void>
  onDelete?: () => Promise<void>
  onClose: () => void
}) {
  const [d, setD] = useState<ResumeDraft>(() => {
    if (!resume) return EMPTY
    const { id: _id, created_at: _c, ...rest } = resume
    return rest
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const set = <K extends keyof ResumeDraft>(k: K, v: ResumeDraft[K]) => setD((x) => ({ ...x, [k]: v }))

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

  return (
    <Panel label="Resume" title={resume ? resume.name : 'New resume'} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!d.name.trim()) return setError('Name is required.')
          run(() =>
            onSave({
              ...d,
              name: d.name.trim(),
              target: clean(d.target),
              overleaf_url: clean(d.overleaf_url),
              pdf_url: clean(d.pdf_url),
              changes: clean(d.changes),
            }),
          )
        }}
        className="flex flex-col gap-3 px-4 py-3 text-[13px]"
      >
        <Field label="Name">
          {(id) => <input id={id} autoFocus={!resume} value={d.name} onChange={(e) => set('name', e.target.value)} placeholder="backend-dotnet-v1" className={INPUT} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kind">
            {(id) => (
              <select id={id} value={d.kind} onChange={(e) => set('kind', e.target.value as Resume['kind'])} className={INPUT}>
                <option value="master">Master</option>
                <option value="tailored">Tailored</option>
              </select>
            )}
          </Field>
          <Field label="Status">
            {(id) => (
              <select id={id} value={d.status} onChange={(e) => set('status', e.target.value as Resume['status'])} className={INPUT}>
                <option value="draft">Draft</option>
                <option value="approved">Approved</option>
                <option value="retired">Retired</option>
              </select>
            )}
          </Field>
        </div>
        <Field label="Made for">
          {(id) => <input id={id} value={d.target ?? ''} onChange={(e) => set('target', e.target.value)} placeholder="Backend roles, .NET" className={INPUT} />}
        </Field>
        <Field label="Overleaf link">
          {(id) => <input id={id} type="url" value={d.overleaf_url ?? ''} onChange={(e) => set('overleaf_url', e.target.value)} placeholder="https://www.overleaf.com/project/..." className={INPUT} />}
        </Field>
        <Field label="PDF link">
          {(id) => <input id={id} type="url" value={d.pdf_url ?? ''} onChange={(e) => set('pdf_url', e.target.value)} className={INPUT} />}
        </Field>
        <Field label="What changed from the master">
          {(id) => (
            <textarea id={id} rows={4} value={d.changes ?? ''} onChange={(e) => set('changes', e.target.value)} className={`${INPUT} h-auto resize-y py-1.5`} />
          )}
        </Field>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <div className="flex items-center gap-2 pt-1">
          <button type="submit" disabled={busy} className="h-7 rounded-[4px] bg-accent px-3 font-medium text-bg hover:opacity-90 disabled:opacity-50">
            {resume ? 'Save' : 'Add resume'}
          </button>
          <button type="button" onClick={onClose} className="h-7 rounded-[4px] px-2 text-muted hover:text-text">
            Cancel
          </button>
          {onDelete &&
            (confirm ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(onDelete)}
                className="ml-auto h-7 rounded-[4px] border border-danger/50 px-2 text-danger hover:bg-danger/10"
              >
                Confirm delete
              </button>
            ) : (
              <button type="button" onClick={() => setConfirm(true)} className="ml-auto h-7 px-2 text-muted hover:text-danger">
                Delete
              </button>
            ))}
        </div>
      </form>
    </Panel>
  )
}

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
