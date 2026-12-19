import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { todayIST } from '../lib/data'
import { addDays, formatDay, planPosition } from '../lib/plan'
import { supabase } from '../lib/supabase'

export type ActivityKind = 'new' | 'revision' | 'prep'
export interface ActivityEntry {
  day: string
  kind: ActivityKind
}
type DayCount = Record<ActivityKind, number>

/** Monday that starts a grid of `weeks` columns ending with the week of `today`. */
export function gridStart(today: string, weeks: number) {
  return addDays(today, 1 - planPosition(today).day - (weeks - 1) * 7)
}

export function countByDay(entries: ActivityEntry[]) {
  const m = new Map<string, DayCount>()
  for (const e of entries) {
    const c = m.get(e.day) ?? { new: 0, revision: 0, prep: 0 }
    c[e.kind] += 1
    m.set(e.day, c)
  }
  return m
}

/** "2 new, 2 revisions, 1 prep", or "Nothing logged". */
export function describe(c: DayCount | undefined) {
  if (!c) return 'Nothing logged'
  const parts = [
    c.new && `${c.new} new`,
    c.revision && `${c.revision} ${c.revision === 1 ? 'revision' : 'revisions'}`,
    c.prep && `${c.prep} prep`,
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Nothing logged'
}

/** Current run (ending today, or yesterday if today is still open) and the longest run. */
export function streaks(active: Set<string>, today: string) {
  let current = 0
  let d = active.has(today) ? today : addDays(today, -1)
  while (active.has(d)) {
    current += 1
    d = addDays(d, -1)
  }
  let best = 0
  let run = 0
  let prev: string | null = null
  for (const day of [...active].sort()) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1
    best = Math.max(best, run)
    prev = day
  }
  return { current, best }
}

const total = (c?: DayCount) => (c ? c.new + c.revision + c.prep : 0)
const level = (n: number) => (n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4)
const SHADES = [
  'bg-border/70',
  'bg-success/30',
  'bg-success/55',
  'bg-success/80',
  'bg-success',
]
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const CELL = 14

/** A month name over the first week of each month, skipped when it would touch the previous name. */
function monthLabels(columns: string[][]) {
  let last = -3
  return columns.map((col, i) => {
    const m = col[0].slice(5, 7)
    if (i > 0 && m === columns[i - 1][0].slice(5, 7)) return ''
    if (i - last < 3) return ''
    last = i
    return MON[Number(m) - 1]
  })
}
const GAP = 4

export function ActivityGrid({ entries, today, weeks = 16 }: { entries: ActivityEntry[]; today: string; weeks?: number }) {
  const counts = countByDay(entries)
  const start = gridStart(today, weeks)
  const columns = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)))
  const active = [...counts.keys()].filter((d) => d >= start && d <= today).length
  const [hover, setHover] = useState<{ day: string; col: number; row: number } | null>(null)

  return (
    <div className="relative w-max" onMouseLeave={() => setHover(null)}>
      <div className="flex gap-[4px] pl-8 text-[11px] text-muted" aria-hidden>
        {monthLabels(columns).map((label, i) => (
          <span key={columns[i][0]} className="h-4 overflow-visible whitespace-nowrap" style={{ width: CELL }}>
            {label}
          </span>
        ))}
      </div>
      <div className="flex">
        <div className="flex w-8 flex-col gap-[4px] text-[11px] text-muted" aria-hidden>
          {['Mon', '', 'Wed', '', 'Fri', '', ''].map((l, i) => (
            <span key={i} className="leading-[14px]" style={{ height: CELL }}>
              {l}
            </span>
          ))}
        </div>
        <div role="img" aria-label={`${active} active days in the last ${weeks} weeks`} className="flex gap-[4px]">
          {columns.map((col, w) => (
            <div key={col[0]} className="flex flex-col gap-[4px]">
              {col.map((d, i) => {
                const future = d > today
                const c = counts.get(d)
                return (
                  <span
                    key={d}
                    title={`${formatDay(d)}: ${describe(c)}`}
                    onMouseEnter={() => !future && setHover({ day: d, col: w, row: i })}
                    onClick={() => !future && setHover({ day: d, col: w, row: i })}
                    className={`rounded-[4px] transition-transform duration-150 ${
                      future ? 'opacity-0' : `${SHADES[level(total(c))]} hover:scale-125`
                    } ${d === today ? 'ring-2 ring-accent ring-offset-1 ring-offset-bg' : ''}`}
                    style={{ width: CELL, height: CELL }}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[11px] text-muted" aria-hidden>
        Less
        {SHADES.map((s) => (
          <span key={s} className={`h-2.5 w-2.5 rounded-[3px] ${s}`} />
        ))}
        More
      </div>
      {hover && (
        <div
          role="status"
          className={`pointer-events-none absolute z-20 whitespace-nowrap rounded-[8px] border border-border bg-surface px-2.5 py-1.5 text-[12px] shadow-lg ${
            // keep it inside the calendar: open leftwards near the right edge, below the cell in the top rows
            hover.col >= weeks - 4 ? '-translate-x-full' : hover.col < 3 ? '' : '-translate-x-1/2'
          } ${hover.row < 2 ? '' : '-translate-y-full'}`}
          style={{
            left: 32 + hover.col * (CELL + GAP) + (hover.col >= weeks - 4 ? CELL : hover.col < 3 ? 0 : CELL / 2),
            top: 16 + hover.row * (CELL + GAP) + (hover.row < 2 ? CELL + 6 : -6),
          }}
        >
          <span className="font-medium">{formatDay(hover.day)}</span>
          <span className="block text-muted">{describe(counts.get(hover.day))}</span>
        </div>
      )}
    </div>
  )
}

export function useActivity(weeks = 16) {
  const today = todayIST()
  return useQuery({
    // under 'attempts' so logging or undoing refreshes it
    queryKey: ['attempts', 'activity', today, weeks],
    queryFn: async (): Promise<ActivityEntry[]> => {
      const from = gridStart(today, weeks)
      const [a, p] = await Promise.all([
        supabase.from('attempts').select('day, kind').gte('day', from),
        supabase.from('prep_items').select('done_on').gte('done_on', from),
      ])
      if (a.error) throw new Error(a.error.message)
      if (p.error) throw new Error(p.error.message)
      return [
        ...(a.data as { day: string; kind: string }[]).map((r) => ({ day: r.day, kind: r.kind === 'new' ? 'new' : 'revision' }) as ActivityEntry),
        ...(p.data as { done_on: string }[]).map((r) => ({ day: r.done_on, kind: 'prep' }) as ActivityEntry),
      ]
    },
  })
}

export function Activity({ weeks = 16 }: { weeks?: number }) {
  const q = useActivity(weeks)
  if (q.isError) return <p className="text-[13px] text-danger">Could not load activity: {q.error.message}</p>
  return <ActivityGrid entries={q.data ?? []} today={todayIST()} weeks={weeks} />
}
