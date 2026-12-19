import { Bar } from '../components/Stats'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence } from 'framer-motion'
import { Pin, PinOff, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AutoSaveText, LinkFields } from '../components/AutoSave'
import { Solutions } from '../components/Solutions'
import { SiteLinks } from '../components/SiteLinks'
import { PageHeader } from '../components/Layout'
import { Panel, PanelHeading, Select } from '../components/Panel'
import { ConfidenceText, DifficultyText, IntervalLadder, OutcomeText } from '../components/Text'
import { fetchAttempts, stepName, todayIST, useLogProblem, useProblems, useSaveNote, useUndoLog, useSaveProblemLinks } from '../lib/data'
import type { ProblemLinks } from '../lib/data'
import { loadPinnedFilters, savePinnedFilters } from '../lib/pinnedFilters'
import { formatShort } from '../lib/plan'
import { subtopicIndex, topicStyle } from '../lib/topicColor'
import type { Attempt, Problem } from '../lib/types'

type DueFilter = 'all' | 'overdue' | 'today' | 'week'

const statusText: Record<Problem['status'], { label: string; cls: string }> = {
  todo: { label: 'Todo', cls: 'text-accent' },
  done: { label: 'Done', cls: 'text-success' },
  skipped: { label: 'Skipped', cls: 'text-muted line-through' },
}

function dueState(p: Problem, today: string): 'overdue' | 'today' | 'later' | null {
  if (!p.next_due) return null
  if (p.next_due < today) return 'overdue'
  if (p.next_due === today) return 'today'
  return 'later'
}

function weekAhead(today: string) {
  const [y, m, d] = today.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 7)).toISOString().slice(0, 10)
}

// ------------------------------------------------------------------ container

export function Problems() {
  const problems = useProblems()
  const saveNote = useSaveNote()
  const saveLinks = useSaveProblemLinks()
  const log = useLogProblem()
  const undo = useUndoLog()

  if (problems.isPending || problems.isError) {
    return (
      <div>
        <PageHeader title="Problems" />
        {problems.isPending ? (
          <p className="px-4 py-6 text-muted md:px-6">Loading problems</p>
        ) : (
          <div className="px-4 py-6 md:px-6">
            <p className="text-danger">Could not load problems: {problems.error.message}</p>
            <button type="button" onClick={() => problems.refetch()} className="mt-2 text-[13px] text-info hover:underline">
              Try again
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <ProblemsView
      problems={problems.data}
      today={todayIST()}
      loadAttempts={fetchAttempts}
      onSaveNote={(id, note) => saveNote.mutateAsync({ id, note })}
      onSaveLinks={(id, links) => saveLinks.mutateAsync({ id, links })}
      onLog={(id, outcome) => log.mutateAsync({ id, outcome })}
      onUndo={(attemptId) => undo.mutateAsync(attemptId)}
      renderSolutions={(id) => <Solutions key={id} problemId={id} />}
    />
  )
}

// ------------------------------------------------------------------ view

export interface ProblemsViewProps {
  problems: Problem[]
  today: string
  loadAttempts: (problemId: string) => Promise<Attempt[]>
  onSaveNote: (problemId: string, note: string) => Promise<unknown>
  onSaveLinks?: (problemId: string, links: ProblemLinks) => Promise<unknown>
  onLog?: (problemId: string, outcome: Attempt['outcome']) => Promise<unknown>
  onUndo?: (attemptId: string) => Promise<unknown>
  renderSolutions?: (problemId: string) => React.ReactNode
}

export function ProblemsView({ problems, today, loadAttempts, onSaveNote, onSaveLinks, onLog, onUndo, renderSolutions }: ProblemsViewProps) {
  const [initial] = useState(loadPinnedFilters)
  const [q, setQ] = useState('')
  const [step, setStep] = useState(initial?.step ?? 'all')
  const [topic, setTopic] = useState(initial?.topic ?? 'all')
  const [status, setStatus] = useState(initial?.status ?? 'all')
  const [conf, setConf] = useState(initial?.conf ?? 'all')
  const [due, setDue] = useState<DueFilter>((initial?.due as DueFilter) ?? 'all')
  const [pinned, setPinned] = useState(initial !== null)

  // While pinned, the filters as they are now open next time.
  useEffect(() => {
    savePinnedFilters(pinned ? { step, topic, status, conf, due } : null)
  }, [pinned, step, topic, status, conf, due])
  const [cursor, setCursor] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([])

  const steps = useMemo(() => [...new Set(problems.map((p) => p.step))].sort((a, b) => a - b), [problems])
  const subIndex = useMemo(() => subtopicIndex(problems), [problems])
  // Subtopics of the chosen topic (A2Z step), or all of them
  const topics = useMemo(
    () => [...new Set(problems.filter((p) => step === 'all' || String(p.step) === step).map((p) => p.topic))],
    [problems, step],
  )

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const limit = weekAhead(today)
    return problems.filter((p) => {
      if (needle && !`${p.title} ${p.topic}`.toLowerCase().includes(needle)) return false
      if (step !== 'all' && String(p.step) !== step) return false
      if (topic !== 'all' && p.topic !== topic) return false
      if (status !== 'all' && p.status !== status) return false
      if (conf !== 'all' && String(p.confidence ?? 'none') !== conf) return false
      if (due !== 'all') {
        const s = dueState(p, today)
        if (due === 'overdue' && s !== 'overdue') return false
        if (due === 'today' && s !== 'today' && s !== 'overdue') return false
        if (due === 'week' && !(p.next_due && p.next_due <= limit)) return false
      }
      return true
    })
  }, [problems, q, step, topic, status, conf, due, today])

  const open = rows.find((r) => r.id === openId) ?? problems.find((r) => r.id === openId) ?? null

  useEffect(() => {
    setCursor((c) => Math.min(c, Math.max(rows.length - 1, 0)))
  }, [rows.length])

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
      if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (['j', 'k', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault()
        const down = e.key === 'j' || e.key === 'ArrowDown'
        const n = Math.max(0, Math.min(cursor + (down ? 1 : -1), rows.length - 1))
        setCursor(n)
        rowRefs.current[n]?.scrollIntoView({ block: 'nearest' })
        if (openId) setOpenId(rows[n]?.id ?? null)
      } else if (e.key === 'Enter' || e.key === 'o') {
        if (rows[cursor]) setOpenId(rows[cursor].id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [rows, cursor, openId])

  const done = problems.filter((p) => p.status === 'done').length
  // With the side panel open, drop secondary columns until there is room.
  const colTopic = open ? 'hidden 2xl:table-cell' : 'hidden lg:table-cell'
  const colMeta = open ? 'hidden xl:table-cell' : 'hidden md:table-cell'

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Problems">
        <span className="text-[13px] text-muted">
          <span className="num text-text">{done}</span>
          <span className="num">/{problems.length}</span> done
        </span>
      </PageHeader>

      <div className="grid shrink-0 grid-cols-3 gap-3 border-b border-border px-4 py-3 md:px-6">
        {(
          [
            ['Easy', 'bg-success'],
            ['Medium', 'bg-warning'],
            ['Hard', 'bg-danger'],
          ] as const
        ).map(([level, color]) => {
          const all = problems.filter((p) => p.difficulty === level)
          const n = all.filter((p) => p.status === 'done').length
          return (
            <div key={level}>
              <p className="flex justify-between text-[13px]">
                <span className="truncate">
                  {level}
                  <span className="hidden sm:inline"> solved</span>
                </span>
                <span className="num text-muted">
                  {n}/{all.length}
                </span>
              </p>
              <Bar done={n} total={all.length} color={color} className="mt-1.5" />
            </div>
          )
        })}
      </div>

      <div
        className={`flex flex-wrap items-center gap-2 border-b border-border px-4 py-2 md:px-6 ${
          filtersOpen ? '' : 'max-md:[&>select]:hidden max-md:[&>.filter-extra]:hidden'
        }`}
      >
        <button
          type="button"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((v) => !v)}
          className="order-first h-10 rounded-[8px] border border-border px-3 text-[13px] md:hidden"
        >
          {filtersOpen ? 'Hide filters' : 'Filters'}
        </button>
        <label className="relative flex items-center max-md:order-first max-md:flex-1 max-md:[&>input]:w-full">
          <Search size={14} strokeWidth={1.5} className="pointer-events-none absolute left-2 text-muted" />
          <input
            ref={searchRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            aria-label="Search problems"
            className="h-8 w-56 rounded-[6px] border border-border bg-bg pl-7 pr-7 text-[13px] placeholder:text-muted focus:border-accent focus:outline-none"
          />
          <kbd className="absolute right-1.5">/</kbd>
        </label>
        <Select
          label="Topic"
          value={step}
          onChange={(v) => {
            setStep(v)
            setTopic('all')
          }}
          options={[['all', 'All topics'], ...steps.map((s) => [String(s), stepName(s)] as [string, string])]}
        />
        <Select
          label="Subtopic"
          value={topic}
          onChange={setTopic}
          options={[['all', 'All subtopics'], ...topics.map((t) => [t, t] as [string, string])]}
        />
        <Select
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            ['all', 'Any status'],
            ['todo', 'Todo'],
            ['done', 'Done'],
            ['skipped', 'Skipped'],
          ]}
        />
        <Select
          label="Confidence"
          value={conf}
          onChange={setConf}
          options={[
            ['all', 'Any confidence'],
            ['1', '1 Low'],
            ['2', '2 Medium'],
            ['3', '3 High'],
            ['none', 'None'],
          ]}
        />
        <Select
          label="Due"
          value={due}
          onChange={(v) => setDue(v as DueFilter)}
          options={[
            ['all', 'Any due'],
            ['overdue', 'Overdue'],
            ['today', 'Due today'],
            ['week', 'Due in 7 days'],
          ]}
        />
        <button
          type="button"
          onClick={() => setPinned((v) => !v)}
          aria-pressed={pinned}
          aria-label={pinned ? 'Pinned' : 'Pin filters'}
          title={pinned ? 'Filters open like this next time. Click to unpin.' : 'Open the page with these filters next time'}
          className={`filter-extra inline-flex h-8 items-center gap-1.5 rounded-[6px] border px-2 text-[13px] focus:border-accent focus:outline-none ${
            pinned ? 'border-accent text-accent' : 'border-border text-muted hover:text-text'
          }`}
        >
          {pinned ? <Pin size={14} strokeWidth={1.75} /> : <PinOff size={14} strokeWidth={1.5} />}
          {pinned ? 'Pinned' : 'Pin filters'}
        </button>
        <span className="num ml-auto text-[12px] text-muted">{rows.length} rows</span>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-auto">
          <table className="w-full border-collapse whitespace-nowrap text-[13px]">
            <thead className="sticky top-0 z-10 bg-surface text-left text-[12px] text-muted">
              <tr className="border-b border-border">
                <Th className="w-12 text-right">#</Th>
                <Th>Problem</Th>
                <Th className={colTopic}>Topic</Th>
                <Th>Difficulty</Th>
                <Th className="hidden sm:table-cell">Status</Th>
                <Th className={colMeta}>Confidence</Th>
                <Th className={colMeta}>Interval</Th>
                <Th className="text-right">Next due</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p, i) => {
                const ds = dueState(p, today)
                const active = i === cursor
                const tint = topicStyle(p.step, subIndex.get(p.topic) ?? 0)
                return (
                  <tr
                    key={p.id}
                    ref={(el) => {
                      rowRefs.current[i] = el
                    }}
                    onClick={() => {
                      setCursor(i)
                      setOpenId(p.id)
                    }}
                    aria-selected={active}
                    className={`h-11 cursor-pointer border-b border-border transition-colors duration-150 ${
                      active ? 'bg-surface-hover' : 'hover:bg-surface-hover'
                    } ${openId === p.id ? 'shadow-[inset_2px_0_0_var(--c-accent)]' : ''} ${p.status === 'done' ? 'row-done' : ''}`}
                  >
                    <td className="num topic-bar px-3 text-right text-muted" style={tint}>
                      {i + 1}
                    </td>
                    <td className="topic-title w-full min-w-40 max-w-0 truncate px-3 text-[14px] font-medium" style={tint}>
                      {p.title}
                    </td>
                    <td className={`topic-text px-3 ${colTopic}`} style={tint}>
                      {p.topic}
                    </td>
                    <td className="px-3">
                      <DifficultyText value={p.difficulty} />
                    </td>
                    <td className={`hidden px-3 sm:table-cell ${statusText[p.status].cls}`}>{statusText[p.status].label}</td>
                    <td className={`px-3 ${colMeta}`}>
                      <ConfidenceText value={p.confidence} />
                    </td>
                    <td className={`px-3 ${colMeta}`}>
                      <IntervalLadder step={p.interval_step} />
                    </td>
                    <td className="px-3 text-right">
                      {p.next_due ? (
                        <span
                          className={`num ${ds === 'overdue' ? 'text-danger' : ds === 'today' ? 'text-warning' : 'text-muted'}`}
                          title={ds === 'overdue' ? 'Overdue' : ds === 'today' ? 'Due today' : undefined}
                        >
                          {formatShort(p.next_due)}
                          {ds === 'overdue' && <span className="sr-only"> overdue</span>}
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
          {rows.length === 0 && <p className="px-6 py-6 text-muted">No problems match these filters.</p>}
          <p className="hidden px-6 py-4 text-[12px] text-muted md:block">
            <kbd>/</kbd> search · <kbd>j</kbd> <kbd>k</kbd> move · <kbd>Enter</kbd> open · <kbd>Esc</kbd> close
          </p>
        </div>

        <AnimatePresence>
          {open && (
            <SidePanel
              key="panel"
              problem={open}
              today={today}
              loadAttempts={loadAttempts}
              onSaveNote={onSaveNote}
              onSaveLinks={onSaveLinks}
              onLog={onLog}
              onUndo={onUndo}
              renderSolutions={renderSolutions}
              onClose={() => setOpenId(null)}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Th({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <th className={`h-8 px-3 font-medium ${className}`}>{children}</th>
}

function SidePanel({
  problem: p,
  today,
  loadAttempts,
  onSaveNote,
  onSaveLinks,
  onLog,
  onUndo,
  renderSolutions,
  onClose,
}: Pick<ProblemsViewProps, 'today' | 'loadAttempts' | 'onSaveNote' | 'onSaveLinks' | 'onLog' | 'onUndo' | 'renderSolutions'> & { problem: Problem; onClose: () => void }) {
  const ds = dueState(p, today)
  const attempts = useQuery({ queryKey: ['attempts', p.id], queryFn: () => loadAttempts(p.id) })
  const [busy, setBusy] = useState(false)
  const [logError, setLogError] = useState<string | null>(null)
  const latest = attempts.data?.[attempts.data.length - 1]
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setLogError(null)
    try {
      await fn()
    } catch (e) {
      setLogError(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }
  return (
    <Panel
      label="Problem details"
      title={p.title}
      onClose={onClose}
      meta={
        <>
          <span>
            {stepName(p.step)} · {p.topic}
          </span>
          <DifficultyText value={p.difficulty} />
        </>
      }
    >
      <dl className="grid grid-cols-[110px_1fr] gap-y-1.5 border-b border-border px-4 py-3 text-[13px]">
        <dt className="text-muted">Status</dt>
        <dd className={statusText[p.status].cls}>{statusText[p.status].label}</dd>
        <dt className="text-muted">Confidence</dt>
        <dd>
          <ConfidenceText value={p.confidence} />
        </dd>
        <dt className="text-muted">Interval</dt>
        <dd>
          <IntervalLadder step={p.interval_step} />
        </dd>
        <dt className="text-muted">Next due</dt>
        <dd className={ds === 'overdue' ? 'text-danger' : ds === 'today' ? 'text-warning' : ''}>
          {p.next_due ? (
            <>
              <span className="num">{formatShort(p.next_due)}</span>
              {ds === 'overdue' && ' · Overdue'}
              {ds === 'today' && ' · Today'}
            </>
          ) : (
            <span className="text-muted">—</span>
          )}
        </dd>
        <dt className="text-muted">Planned</dt>
        <dd className="num">{p.planned_week ? `W${p.planned_week}` : '—'}</dd>
      </dl>

      {onLog && (
        <section className="border-b border-border px-4 py-3">
          <PanelHeading>{p.status === 'done' ? 'Log a revision' : 'Mark done today'}</PanelHeading>
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            {(['clean', 'struggled', 'failed'] as const).map((o) => (
              <button
                key={o}
                type="button"
                disabled={busy}
                onClick={() => act(() => onLog(p.id, o))}
                className="h-8 rounded-[6px] border border-border px-2 capitalize text-muted hover:border-accent hover:text-text disabled:opacity-50"
              >
                {o}
              </button>
            ))}
            {onUndo && latest && (
              <button type="button" disabled={busy} onClick={() => act(() => onUndo(latest.id))} className="ml-auto h-8 px-2 text-muted hover:text-danger">
                Undo last
              </button>
            )}
          </div>
          {logError && <p role="alert" className="mt-1 text-[13px] text-danger">{logError}</p>}
        </section>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-border px-4 py-3 text-[13px]">
        <SiteLinks links={p} size={18} />
        {!p.leetcode_url && !p.gfg_url && !p.tuf_url && <span className="text-muted">No links</span>}
      </div>

      {onSaveLinks && (
        <section className="border-b border-border px-4 py-3">
          <PanelHeading>Edit links</PanelHeading>
          <LinkFields
            key={p.id}
            fields={[
              { key: 'leetcode_url', label: 'LeetCode', initial: p.leetcode_url ?? '', placeholder: 'https://leetcode.com/problems/...' },
              { key: 'gfg_url', label: 'GFG', initial: p.gfg_url ?? '', placeholder: 'https://www.geeksforgeeks.org/problems/...' },
              { key: 'tuf_url', label: 'TUF', initial: p.tuf_url ?? '', placeholder: 'https://takeuforward.org/...' },
            ]}
            onSave={(links) => onSaveLinks(p.id, links)}
          />
        </section>
      )}

      <section className="border-b border-border px-4 py-3">
        <AutoSaveText
          key={p.id}
          label="Note"
          initial={p.note ?? ''}
          onSave={(note) => onSaveNote(p.id, note)}
          placeholder="Key idea, edge cases, mistakes"
        />
      </section>

      {renderSolutions?.(p.id)}

      <section className="px-4 py-3">
        <PanelHeading>Attempts</PanelHeading>
        {attempts.isPending ? (
          <p className="text-[13px] text-muted">Loading</p>
        ) : attempts.isError ? (
          <p className="text-[13px] text-danger">Could not load attempts: {attempts.error.message}</p>
        ) : attempts.data.length === 0 ? (
          <p className="text-[13px] text-muted">
            {p.status === 'done' ? 'Solved before Cadence. No attempts logged here yet.' : 'No attempts yet.'}
          </p>
        ) : (
          <table className="w-full text-[13px]">
            <tbody>
              {[...attempts.data].reverse().map((a) => (
                <tr key={a.id} className="h-8 border-b border-border last:border-b-0">
                  <td className="num text-muted">{formatShort(a.day)}</td>
                  <td className="text-muted">{a.kind === 'new' ? 'New' : 'Revision'}</td>
                  <td>
                    <OutcomeText value={a.outcome} />
                  </td>
                  <td className="num text-right text-muted">{a.minutes != null ? `${a.minutes}m` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </Panel>
  )
}

