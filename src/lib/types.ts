export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export type ProblemStatus = 'todo' | 'done' | 'skipped'
export type Outcome = 'clean' | 'struggled' | 'failed'
export type DayType = 'normal' | 'light' | 'comeback' | 'off'
export type Confidence = 1 | 2 | 3

export interface Attempt {
  id: string
  kind: 'new' | 'revision'
  outcome: Outcome
  day: string // plan day (IST) the attempt counts for
  done_at: string // timestamp
  minutes: number | null
}

export interface Problem {
  id: string
  step: number
  topic: string
  title: string
  difficulty: Difficulty
  leetcode_url: string | null
  gfg_url: string | null
  tuf_url: string | null
  status: ProblemStatus
  planned_week: number | null
  plan_order: number | null
  note: string | null
  /** revision_state, null when not in the revision cycle */
  interval_step: number | null // 0..4, 4 = Mastered
  next_due: string | null // ISO date
  confidence: Confidence | null
}
