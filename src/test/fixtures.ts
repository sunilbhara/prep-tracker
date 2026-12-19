import type { PlanProblem, TodayPlan } from '../lib/engine'

let n = 0
export function problem(title: string, extra: Partial<PlanProblem> = {}): PlanProblem {
  n += 1
  return {
    id: `p${n}`, title, topic: 'Array - Medium', step: 3, difficulty: 'Medium',
    leetcode_url: 'https://leetcode.com/problems/x/', gfg_url: null, tuf_url: null, note: null, planned_week: 1,
    interval_step: null, next_due: null, confidence: null, easy_win: false, done: false, outcome: null, attempt_id: null,
    ...extra,
  }
}

export function plan(extra: Partial<TodayPlan> = {}): TodayPlan {
  return {
    date: '2026-12-08', plan_week: 1, plan_day: 2, day_type: 'normal', preset: false, timed_set: false,
    streak: 4, yesterday_zero: false, message: null,
    capacity: { new: 3, revise: 4, catch_up: 0 },
    week: { target: 21, done_new: 3, revisions: 4 },
    solve: [problem('Reverse Pairs', { difficulty: 'Hard' }), problem('Word Break'), problem('Sudoku Solver', { difficulty: 'Hard' })],
    revise: [problem("Pascal's Triangle", { interval_step: 0, next_due: '2026-12-08', confidence: 2 })],
    catch_up: { size: 0, items: [] },
    tonight: [{ id: 'r1', track: 'CS', title: 'SOLID principles', planned_week: 1, done: false }],
    trimmed: [],
    checkpoint: { title: 'Heaps, Greedy and backlog done', due_on: '2027-01-03', days_left: 26 },
    ...extra,
  }
}

// ------------------------------------------------------------------ Problems screen

import type { Attempt, Problem } from '../lib/types'

let pn = 0
export function row(title: string, extra: Partial<Problem> = {}): Problem {
  pn += 1
  return {
    id: `r${pn}`, step: 3, topic: 'Array - Medium', title, difficulty: 'Medium',
    leetcode_url: null, gfg_url: null, tuf_url: 'https://takeuforward.org/x', status: 'todo',
    planned_week: null, plan_order: null, note: null, interval_step: null, next_due: null, confidence: null,
    ...extra,
  }
}

export const PROBLEM_ROWS: Problem[] = [
  row('2Sum Problem', { status: 'done', interval_step: 4, confidence: 3, difficulty: 'Easy' }),
  row("Kadane's Algorithm, maximum subarray sum", { status: 'done', interval_step: 2, next_due: '2026-12-08', confidence: 3 }),
  row('Next Permutation', { status: 'done', interval_step: 1, next_due: '2026-12-06', confidence: 2, note: 'Find first dip from right.' }),
  row('Sudoku Solver', { step: 7, topic: 'Hard Recursion', difficulty: 'Hard', planned_week: 1, plan_order: 8 }),
  row('LFU Cache', { step: 9, topic: 'Heap - Hard', difficulty: 'Hard', planned_week: 2, plan_order: 13 }),
]

export const ATTEMPTS: Record<string, Attempt[]> = {
  [PROBLEM_ROWS[2].id]: [
    { id: 'a1', kind: 'new', outcome: 'struggled', day: '2026-11-30', done_at: '2026-11-30T10:00:00Z', minutes: 40 },
    { id: 'a2', kind: 'revision', outcome: 'struggled', day: '2026-12-03', done_at: '2026-12-03T10:00:00Z', minutes: 22 },
  ],
}

// ------------------------------------------------------------------ Prep / Applications screens

import type { Application, Prep } from '../lib/data'

export function prepItem(title: string, extra: Partial<Prep> = {}): Prep {
  pn += 1
  return {
    id: `prep${pn}`, track: 'CS', title, planned_week: 1, plan_order: pn, status: 'todo',
    done_on: null, confidence: null, notes: null, body: {}, ...extra,
  }
}

export const PREP: Prep[] = [
  prepItem('OOP in C#', { status: 'done', done_on: '2026-12-08' }),
  prepItem('SOLID principles'),
  prepItem('DBMS + SQL', { planned_week: 2 }),
  prepItem('Story: hardest bug you fixed', { track: 'Behavioral', planned_week: 10, body: { situation: 'Prod outage' } }),
]

export function app(company: string, extra: Partial<Application> = {}): Application {
  pn += 1
  return {
    id: `app${pn}`, company, role: 'SDE 2', source: null, contact: null, stage: 'Applied',
    applied_on: '2026-12-01', next_step: null, next_step_on: null, notes: null,
    entry_type: 'manual', job_url: null, location: null, match_score: null, match_notes: null, referral: false,
    resume_version: null, oa_on: null, interview_on: null, offer_on: null, closed_on: null, closed_reason: null, relevance_note: null,
    company_id: null, resume_id: null, ...extra,
  }
}
