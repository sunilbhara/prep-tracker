import { motion, useReducedMotion } from 'framer-motion'
import { ease } from '../lib/motion'

const W = 640
const H = 200
const PAD = { top: 12, right: 12, bottom: 24, left: 40 }

export interface ChartWeek {
  week_no: number
  target_new: number
  done_new: number
}

/** Cumulative series: planned for all 16 weeks, solved up to the current week. */
export function solvedSeries(weeks: ChartWeek[], baseline: number, currentWeek: number) {
  let plan = baseline
  let done = baseline
  const planned: number[] = []
  const solved: number[] = []
  for (const w of [...weeks].sort((a, b) => a.week_no - b.week_no)) {
    plan += w.target_new
    planned.push(plan)
    if (w.week_no <= currentWeek) {
      done += w.done_new
      solved.push(done)
    }
  }
  return { planned, solved }
}

/** Problems solved, cumulative, against the plan. Hand-written SVG, no chart library. */
export function SolvedChart({ weeks, baseline, currentWeek }: { weeks: ChartWeek[]; baseline: number; currentWeek: number }) {
  const reduce = useReducedMotion()
  const { planned, solved } = solvedSeries(weeks, baseline, currentWeek)
  const n = planned.length
  if (n === 0) return null

  const lo = Math.floor(baseline / 50) * 50
  const hi = Math.max(lo + 50, Math.ceil(Math.max(...planned, ...solved) / 50) * 50)
  const x = (i: number) => PAD.left + (i * (W - PAD.left - PAD.right)) / Math.max(n - 1, 1)
  const y = (v: number) => PAD.top + ((hi - v) * (H - PAD.top - PAD.bottom)) / (hi - lo)
  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const ticks = [0, 1, 2, 3, 4].map((k) => lo + ((hi - lo) * k) / 4)

  const last = solved.length - 1
  const summary =
    solved.length > 0
      ? `Solved ${solved[last]} by week ${solved.length}, plan ${planned[last]}. Plan reaches ${planned[n - 1]} by week ${n}.`
      : `Plan: ${baseline} solved now, ${planned[n - 1]} by week ${n}. Nothing logged in the plan yet.`

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-[820px]" role="img" aria-label={summary}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--c-border)" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t) + 3} textAnchor="end" className="fill-[var(--c-text-muted)] font-mono text-[10px]">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {planned.map((_, i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 6}
            textAnchor="middle"
            className={`font-mono text-[10px] ${i + 1 === currentWeek ? 'fill-[var(--c-accent)]' : 'fill-[var(--c-text-muted)]'}`}
          >
            {i + 1}
          </text>
        ))}
        <path d={path(planned)} fill="none" stroke="var(--c-text-muted)" strokeWidth={1.5} strokeDasharray="4 4" />
        {solved.length > 0 && (
          <>
            <motion.path
              d={path(solved)}
              fill="none"
              stroke="var(--c-accent)"
              strokeWidth={2}
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.25, ease }}
            />
            {solved.map((v, i) => (
              <circle key={i} cx={x(i)} cy={y(v)} r={2.5} fill="var(--c-accent)" />
            ))}
          </>
        )}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4 bg-accent" /> Solved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block w-4 border-t-[1.5px] border-dashed border-muted" /> Plan
        </span>
        <span>Across: plan week</span>
      </figcaption>
    </figure>
  )
}
