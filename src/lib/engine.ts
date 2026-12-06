// Client for the Postgres engine (supabase/migrations/*_engine.sql). The engine decides; the app renders.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { DayType, Difficulty, Outcome } from './types'
import { supabase } from './supabase'

export interface PlanProblem {
  id: string
  title: string
  topic: string
  step: number
  difficulty: Difficulty
  leetcode_url: string | null
  gfg_url: string | null
  tuf_url: string | null
  note: string | null
  planned_week: number | null
  interval_step: number | null
  next_due: string | null
  confidence: 1 | 2 | 3 | null
  easy_win: boolean
  done: boolean
  outcome: Outcome | null
  attempt_id: string | null
}

export interface PlanPrep {
  id: string
  track: string
  title: string
  planned_week: number | null
  done: boolean
}

export interface TodayPlan {
  date: string
  plan_week: number
  plan_day: number
  day_type: DayType
  preset: boolean
  timed_set: boolean
  streak: number
  yesterday_zero: boolean
  message: string | null
  capacity: { new: number; revise: number; catch_up: number }
  week: { target: number; done_new: number; revisions: number }
  solve: PlanProblem[]
  revise: PlanProblem[]
  catch_up: { size: number; items: PlanProblem[] }
  tonight: PlanPrep[]
  trimmed: { title: string; reason: string; on: string }[]
  checkpoint: { title: string; due_on: string; days_left: number } | null
}

/** Shown before Mon 7 Dec. */
export interface PrePlan {
  date: string
  before_start: true
  starts_on: string
  days_to_start: number
  first_day: { title: string; topic: string; difficulty: Difficulty }[]
  due_revisions: number
}

export const isPrePlan = (p: TodayPlan | PrePlan): p is PrePlan => 'before_start' in p

/**
 * Dev only: `?date=YYYY-MM-DD` runs the app as if it were that day (logs are recorded on that day).
 * Ignored in production builds.
 */
export function devDate(): string | null {
  if (!import.meta.env.DEV) return null
  const d = new URLSearchParams(window.location.search).get('date')
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null
}

export const planKey = ['today_plan'] as const

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

export function useTodayPlan() {
  return useQuery({
    queryKey: planKey,
    queryFn: () => rpc<TodayPlan | PrePlan>('today_plan', { p_date: devDate() }),
    refetchOnWindowFocus: true, // picks up the new day after midnight
  })
}

/** Apply a change to every problem with this id in the cached plan. */
function patchProblem(plan: TodayPlan, id: string, patch: Partial<PlanProblem>): TodayPlan {
  const fix = (list: PlanProblem[]) => list.map((p) => (p.id === id ? { ...p, ...patch } : p))
  return {
    ...plan,
    solve: fix(plan.solve),
    revise: fix(plan.revise),
    catch_up: { ...plan.catch_up, items: fix(plan.catch_up.items) },
  }
}

function useOptimistic<V>(
  mutationFn: (v: V) => Promise<unknown>,
  apply: (plan: TodayPlan, v: V) => TodayPlan,
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: planKey })
      const prev = qc.getQueryData<TodayPlan | PrePlan>(planKey)
      if (prev && !isPrePlan(prev)) qc.setQueryData(planKey, apply(prev, v))
      return { prev }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(planKey, ctx.prev)
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: planKey })
      // other screens read what the engine just changed
      for (const key of ['problems', 'attempts', 'prep_items']) qc.invalidateQueries({ queryKey: [key] })
    },
  })
}

export function useLogOutcome() {
  return useOptimistic(
    (v: { problemId: string; outcome: Outcome }) =>
      rpc('log_outcome', { p_problem_id: v.problemId, p_outcome: v.outcome, p_date: devDate() }),
    (plan, v) => patchProblem(plan, v.problemId, { done: true, outcome: v.outcome }),
  )
}

export function useUndoAttempt() {
  return useOptimistic(
    (v: { problemId: string; attemptId: string }) => rpc('undo_attempt', { p_attempt_id: v.attemptId }),
    (plan, v) => patchProblem(plan, v.problemId, { done: false, outcome: null, attempt_id: null }),
  )
}

export function useCompletePrep() {
  return useOptimistic(
    (v: { itemId: string; done: boolean }) => rpc('complete_prep', { p_item_id: v.itemId, p_done: v.done, p_date: devDate() }),
    (plan, v) => ({ ...plan, tonight: plan.tonight.map((t) => (t.id === v.itemId ? { ...t, done: v.done } : t)) }),
  )
}

export function useSetDayType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { date: string; type: 'normal' | 'light' | 'off' }) =>
      rpc('set_day_type', { p_date: v.date, p_type: v.type }),
    onSuccess: () => qc.invalidateQueries({ queryKey: planKey }),
  })
}
