import { Bar } from '../components/Stats'
import { AnimatePresence } from 'framer-motion'
import { BookOpen, Check, Code2, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AutoSaveText, LinkFields } from '../components/AutoSave'
import { Markdown } from '../components/Markdown'
import { PageHeader } from '../components/Layout'
import { Panel, PanelHeading, Select } from '../components/Panel'
import { ConfidenceText } from '../components/Text'
import { type Prep, type Star, TRACKS, todayIST, usePrepItems, useSavePrep, useTogglePrep } from '../lib/data'
import { formatShort, planPosition } from '../lib/plan'
import type { Confidence } from '../lib/types'

const STAR_FIELDS: { key: keyof Star; label: string; hint: string }[] = [
  { key: 'situation', label: 'Situation', hint: 'Context, team, stakes' },
  { key: 'task', label: 'Task', hint: 'What you owned' },
  { key: 'action', label: 'Action', hint: 'What you did, in first person' },
  { key: 'result', label: 'Result', hint: 'Numbers, outcome, what you learned' },
]

export const hasStar = (p: Prep) => p.track === 'Behavioral'
export const starFilled = (p: Prep) => STAR_FIELDS.filter((f) => p.body?.[f.key]?.trim()).length

// ------------------------------------------------------------------ container

export function PrepPage() {
  const items = usePrepItems()
  const toggle = useTogglePrep()
  const save = useSavePrep()

  if (items.isPending || items.isError) {
    return (
      <div>
        <PageHeader title="Prep" />
        {items.isPending ? (
          <p className="px-4 py-6 text-muted md:px-6">Loading prep items</p>
        ) : (
          <div className="px-4 py-6 md:px-6">
            <p className="text-danger">Could not load prep items: {items.error.message}</p>
            <button type="button" onClick={() => items.refetch()} className="mt-2 text-[13px] text-info hover:underline">
              Try again
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {toggle.isError && (
        <p role="alert" className="border-b border-border px-4 py-2 text-[13px] text-danger md:px-6">
          Could not update: {toggle.error.message}
        </p>
      )}
      <PrepView
        items={items.data}
        today={todayIST()}
        onToggle={(id, done) => toggle.mutate({ id, done })}
        onSave={(id, patch) => save.mutateAsync({ id, patch })}
      />
    </>
  )
}

// ------------------------------------------------------------------ view

export interface PrepViewProps {
  items: Prep[]
  today: string
  onToggle: (id: string, done: boolean) => void
  onSave: (id: string, patch: Partial<Pick<Prep, 'notes' | 'body' | 'confidence' | 'notes_url' | 'video_url' | 'github_url'>>) => Promise<unknown>
}

type WeekState = 'this' | 'behind' | 'later' | 'done'

function weekState(p: Prep, week: number): WeekState {
  if (p.status === 'done') return 'done'
  if (p.planned_week == null) return 'later'
  if (p.planned_week === week) return 'this'
  if (p.planned_week < week) return 'behind'
  return 'later'
}

export function PrepView({ items, today, onToggle, onSave }: PrepViewProps) {
  const week = planPosition(today).week // < 1 before the plan starts
  const [status, setStatus] = useState('all')
  const [track, setTrack] = useState('all')
  const [cursor, setCursor] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const rowRefs = useRef<Record<string, HTMLLIElement | null>>({})

  const groups = useMemo(() => {
    const visible = items.filter(
      (p) => (status === 'all' || p.status === status) && (track === 'all' || p.track === track),
    )
    return TRACKS.map((t) => ({
      track: t,
      all: items.filter((p) => p.track === t),
      rows: visible.filter((p) => p.track === t),
    })).filter((g) => g.rows.length > 0)
  }, [items, status, track])

  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups])
  const open = items.find((p) => p.id === openId) ?? null

  useEffect(() => {
    setCursor((c) => Math.min(c, Math.max(flat.length - 1, 0)))
  }, [flat.length])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const inField = (e.target as HTMLElement).closest('input, textarea, select')
      if (e.key === 'Escape') {
        if (inField) (e.target as HTMLElement).blur()
        else setOpenId(null)
        return
      }
      if (inField) return
      const cur = flat[cursor]
      if (['j', 'k', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault()
        const down = e.key === 'j' || e.key === 'ArrowDown'
        const n = Math.max(0, Math.min(cursor + (down ? 1 : -1), flat.length - 1))
        setCursor(n)
        rowRefs.current[flat[n]?.id]?.scrollIntoView({ block: 'nearest' })
        if (openId) setOpenId(flat[n]?.id ?? null)
      } else if ((e.key === 'Enter' || e.key === 'o') && cur) {
        setOpenId(cur.id)
      } else if (e.key === 'x' && cur) {
        onToggle(cur.id, cur.status !== 'done')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [flat, cursor, openId, onToggle])

  const done = items.filter((p) => p.status === 'done').length
  const thisWeek = items.filter((p) => p.planned_week === week)
  const behind = items.filter((p) => weekState(p, week) === 'behind').length

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Prep">
        <span className="text-[13px] text-muted">
          <span className="num text-text">{done}</span>
          <span className="num">/{items.length}</span> done
        </span>
        {week >= 1 && thisWeek.length > 0 && (
          <span className="text-[13px] text-muted">
            <span className="num">W{week}</span>{' '}
            <span className="num text-prep">
              {thisWeek.filter((p) => p.status === 'done').length}/{thisWeek.length}
            </span>
          </span>
        )}
        {behind > 0 && (
          <span className="text-[13px] text-danger">
            <span className="num">{behind}</span> behind
          </span>
        )}
      </PageHeader>

      <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto border-b border-border px-4 py-3 md:px-6">
        {TRACKS.map((t) => {
          const all = items.filter((p) => p.track === t)
          if (!all.length) return null
          const n = all.filter((p) => p.status === 'done').length
          const on = track === t
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              aria-label={`Show only ${t}`}
              onClick={() => setTrack(on ? 'all' : t)}
              className={`min-w-36 flex-1 rounded-[10px] border p-3 text-left transition-colors duration-150 ${
                on ? 'border-prep bg-prep/10' : 'border-border bg-surface hover:bg-surface-hover'
              }`}
            >
              <span className="block truncate text-[13px] font-medium">{t}</span>
              <span className="num block text-[22px] leading-8">
                {n}
                <span className="text-[13px] text-muted">/{all.length}</span>
              </span>
              <Bar done={n} total={all.length} color="bg-prep" className="mt-1" />
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2 md:px-6">
        <Select
          label="Track"
          value={track}
          onChange={setTrack}
          options={[['all', 'All tracks'], ...TRACKS.map((t) => [t, t] as [string, string])]}
        />
        <Select
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            ['all', 'Any status'],
            ['todo', 'Todo'],
            ['done', 'Done'],
          ]}
        />
        <span className="num ml-auto text-[12px] text-muted">{flat.length} items</span>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-auto">
          {groups.map((g) => (
            <section key={g.track} aria-label={g.track}>
              <h2 className="sticky top-0 z-10 flex h-8 items-center gap-2 border-b border-border bg-surface px-4 text-[13px] font-medium text-prep md:px-6">
                {g.track}
                <span className="num font-normal normal-case tracking-normal text-muted">
                  {g.all.filter((p) => p.status === 'done').length}/{g.all.length}
                </span>
              </h2>
              <ul>
                {g.rows.map((p) => {
                  const i = flat.indexOf(p)
                  const ws = weekState(p, week)
                  const star = hasStar(p) ? starFilled(p) : null
                  return (
                    <li
                      key={p.id}
                      ref={(el) => {
                        rowRefs.current[p.id] = el
                      }}
                      aria-selected={i === cursor}
                      onClick={() => {
                        setCursor(i)
                        setOpenId(p.id)
                      }}
                      className={`flex h-12 cursor-pointer items-center gap-3 border-b border-border px-4 text-[14px] transition-colors duration-150 md:px-6 ${
                        i === cursor ? 'bg-surface-hover' : 'hover:bg-surface-hover'
                      } ${openId === p.id ? 'shadow-[inset_2px_0_0_var(--c-accent)]' : ''}`}
                    >
                      <DoneToggle item={p} onToggle={onToggle} />
                      <span className={`min-w-0 flex-1 truncate ${p.status === 'done' ? 'text-muted' : 'font-medium'}`}>
                        {p.title}
                      </span>
                      {star !== null && (
                        <span className={`num hidden text-[12px] sm:inline ${star === 4 ? 'text-success' : 'text-muted'}`}>
                          STAR {star}/4
                        </span>
                      )}
                      <PrepLinks item={p} />
                      <WeekText item={p} state={ws} />
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          {flat.length === 0 && <p className="px-6 py-6 text-muted">No prep items match these filters.</p>}
          <p className="hidden px-6 py-4 text-[12px] text-muted md:block">
            <kbd>j</kbd> <kbd>k</kbd> move · <kbd>x</kbd> done · <kbd>Enter</kbd> open · <kbd>Esc</kbd> close
          </p>
        </div>

        <AnimatePresence>
          {open && (
            <PrepPanel key="panel" item={open} week={week} onToggle={onToggle} onSave={onSave} onClose={() => setOpenId(null)} />
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function DoneToggle({ item: p, onToggle }: { item: Prep; onToggle: PrepViewProps['onToggle'] }) {
  const done = p.status === 'done'
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={`${done ? 'Mark not done' : 'Mark done'}: ${p.title}`}
      onClick={(e) => {
        e.stopPropagation()
        onToggle(p.id, !done)
      }}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors duration-150 ${
        done ? 'border-prep bg-prep text-bg' : 'border-border hover:border-prep'
      }`}
    >
      {done && <Check size={12} strokeWidth={2} />}
    </button>
  )
}

const RESOURCES = [
  { key: 'notes_url', label: 'Notes', Icon: BookOpen },
  { key: 'video_url', label: 'Video', Icon: Play },
  { key: 'github_url', label: 'GitHub', Icon: Code2 },
] as const

function PrepLinks({ item: p, labels = false }: { item: Prep; labels?: boolean }) {
  return RESOURCES.map(({ key, label, Icon }) => {
    const href = p[key]
    if (!href || !/^https?:\/\//i.test(href)) return null
    return (
      <a
        key={key}
        href={href}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        aria-label={`${label}: ${p.title}`}
        className="inline-flex shrink-0 items-center gap-1 text-muted hover:text-info"
      >
        <Icon size={14} strokeWidth={1.5} />
        {labels && label}
      </a>
    )
  })
}

/** Notes open as a preview; Edit switches to the Markdown text. */
function Notes({ item: p, onSave }: { item: Prep; onSave: PrepViewProps['onSave'] }) {
  const [editing, setEditing] = useState(!p.notes)
  return (
    <section className="border-b border-border px-4 py-3" aria-label="Revision notes">
      {!!p.notes && (
        <button type="button" onClick={() => setEditing(!editing)} className="float-right text-[12px] text-info hover:underline">
          {editing ? 'Preview' : 'Edit'}
        </button>
      )}
      {editing || !p.notes ? (
        <AutoSaveText
          label="Notes"
          rows={12}
          initial={p.notes ?? ''}
          onSave={(notes) => onSave(p.id, { notes: notes || null })}
          placeholder={hasStar(p) ? 'Follow-up questions to expect' : 'Markdown: # heading, - list, **bold**, ``` code'}
        />
      ) : (
        <>
          <PanelHeading>Notes</PanelHeading>
          <Markdown text={p.notes} />
        </>
      )}
    </section>
  )
}

function WeekText({ item: p, state }: { item: Prep; state: WeekState }) {
  if (state === 'done') {
    return <span className="num w-24 shrink-0 text-right text-[12px] text-success">{p.done_on ? `Done ${formatShort(p.done_on)}` : 'Done'}</span>
  }
  const cls = state === 'this' ? 'text-accent' : state === 'behind' ? 'text-danger' : 'text-muted'
  const label = state === 'this' ? 'this week' : state === 'behind' ? 'behind' : ''
  return (
    <span className={`num w-24 shrink-0 text-right text-[12px] ${cls}`}>
      {p.planned_week ? `W${p.planned_week}` : '—'}
      {label && <span className="font-sans"> · {label}</span>}
    </span>
  )
}

function PrepPanel({
  item: p,
  week,
  onToggle,
  onSave,
  onClose,
}: Pick<PrepViewProps, 'onToggle' | 'onSave'> & { item: Prep; week: number; onClose: () => void }) {
  const ws = weekState(p, week)
  const done = p.status === 'done'
  return (
    <Panel
      label="Prep item details"
      title={p.title}
      onClose={onClose}
      meta={
        <>
          <span className="text-prep">{p.track}</span>
          <span className="num">{p.planned_week ? `W${p.planned_week}` : 'Unplanned'}</span>
        </>
      }
    >
      <dl className="grid grid-cols-[110px_1fr] items-center gap-y-1.5 border-b border-border px-4 py-3 text-[13px]">
        <dt className="text-muted">Status</dt>
        <dd className="flex items-center gap-3">
          <span className={done ? 'text-success' : ws === 'behind' ? 'text-danger' : ws === 'this' ? 'text-accent' : ''}>
            {done ? `Done${p.done_on ? ` · ${formatShort(p.done_on)}` : ''}` : ws === 'behind' ? 'Behind' : ws === 'this' ? 'This week' : 'Todo'}
          </span>
          <button
            type="button"
            onClick={() => onToggle(p.id, !done)}
            className="h-8 rounded-[6px] border border-border px-2 text-[13px] text-muted hover:border-prep hover:text-text"
          >
            {done ? 'Mark not done' : 'Mark done'}
            <kbd className="ml-2">x</kbd>
          </button>
        </dd>
        <dt className="text-muted">Confidence</dt>
        <dd className="flex items-center gap-3">
          <Select
            label="Confidence"
            value={String(p.confidence ?? '')}
            neutral=""
            onChange={(v) => onSave(p.id, { confidence: v ? (Number(v) as Confidence) : null })}
            options={[
              ['', 'Not rated'],
              ['1', '1 Low'],
              ['2', '2 Medium'],
              ['3', '3 High'],
            ]}
          />
          {p.confidence && <ConfidenceText value={p.confidence} />}
        </dd>
      </dl>

      {hasStar(p) && (
        <section className="border-b border-border px-4 py-3" aria-label="STAR story">
          <PanelHeading>
            STAR <span className="num ml-1 font-normal normal-case tracking-normal">{starFilled(p)}/4</span>
          </PanelHeading>
          <div className="flex flex-col gap-3">
            {STAR_FIELDS.map((f) => (
              <AutoSaveText
                key={`${p.id}:${f.key}`}
                label={f.label}
                hint={f.hint}
                rows={3}
                initial={p.body?.[f.key] ?? ''}
                onSave={(value) => onSave(p.id, { body: { ...p.body, [f.key]: value || undefined } })}
              />
            ))}
          </div>
        </section>
      )}

      <Notes key={`notes:${p.id}`} item={p} onSave={onSave} />

      <section className="px-4 py-3">
        <PanelHeading>Resources</PanelHeading>
        <div className="mb-2 flex gap-4 text-[13px] empty:hidden">
          <PrepLinks item={p} labels />
        </div>
        <LinkFields
          key={`links:${p.id}`}
          fields={[
            { key: 'notes_url', label: 'Notes link', initial: p.notes_url ?? '', placeholder: 'https://docs.google.com/...' },
            { key: 'video_url', label: 'YouTube', initial: p.video_url ?? '', placeholder: 'https://youtube.com/...' },
            { key: 'github_url', label: 'GitHub', initial: p.github_url ?? '', placeholder: 'https://github.com/...' },
          ]}
          onSave={(links) => onSave(p.id, links)}
        />
      </section>
    </Panel>
  )
}
