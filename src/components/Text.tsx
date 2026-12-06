import { INTERVALS } from '../lib/plan'
import type { Difficulty, Outcome } from '../lib/types'

const diffColor: Record<Difficulty, string> = {
  Easy: 'text-success',
  Medium: 'text-warning',
  Hard: 'text-danger',
}
const diffDot: Record<Difficulty, string> = {
  Easy: 'bg-success',
  Medium: 'bg-warning',
  Hard: 'bg-danger',
}

/** Difficulty as colored word with a small square marker. Never color alone. */
export function DifficultyText({ value }: { value: Difficulty }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${diffColor[value]}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-[1px] ${diffDot[value]}`} />
      {value}
    </span>
  )
}

const outcomeColor: Record<Outcome, string> = {
  clean: 'text-success',
  struggled: 'text-warning',
  failed: 'text-danger',
}
const outcomeLabel: Record<Outcome, string> = {
  clean: 'Clean',
  struggled: 'Struggled',
  failed: 'Failed',
}

export function OutcomeText({ value }: { value: Outcome }) {
  return <span className={outcomeColor[value]}>{outcomeLabel[value]}</span>
}

export function ConfidenceText({ value }: { value: 1 | 2 | 3 | null }) {
  if (value === null) return <span className="text-muted">—</span>
  const label = value === 3 ? 'High' : value === 2 ? 'Medium' : 'Low'
  const color = value === 3 ? 'text-success' : value === 2 ? 'text-warning' : 'text-danger'
  return (
    <span className={color}>
      <span className="num">{value}</span> {label}
    </span>
  )
}

/** Revision ladder: 4 steps (1d, 3d, 7d, 21d), filled up to the current step, plus the word. */
export function IntervalLadder({ step }: { step: number | null }) {
  if (step === null) return <span className="text-muted">—</span>
  const mastered = step >= INTERVALS.length
  return (
    <span className={`inline-flex items-center gap-1.5 ${mastered ? 'text-success' : 'text-info'}`}>
      <span aria-hidden className="inline-flex items-end gap-[2px]">
        {INTERVALS.map((_, i) => (
          <span
            key={i}
            className={`w-[3px] rounded-[1px] ${i <= step ? (mastered ? 'bg-success' : 'bg-info') : 'bg-border'}`}
            style={{ height: 4 + i * 2 }}
          />
        ))}
      </span>
      <span className="num">{mastered ? 'Mastered' : `${INTERVALS[step]}d`}</span>
    </span>
  )
}
