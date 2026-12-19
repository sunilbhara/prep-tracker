// Reads and free-text writes for the Problems, Prep and Applications screens.
// Status changes still go through the engine RPCs (see engine.ts); RLS + column grants enforce that.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { devDate, planKey } from './engine'
import { supabase } from './supabase'
import type { Attempt, Confidence, Difficulty, Problem, ProblemStatus } from './types'

// ------------------------------------------------------------------ dates

/** Today in IST (the plan's timezone), or the dev `?date=` override. */
export function todayIST(): string {
  return devDate() ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
}

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message)
  return data as T
}

// ------------------------------------------------------------------ problems

interface ProblemRow {
  id: string
  source_key: string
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
  revision_state: { interval_step: number; next_due: string | null; confidence: Confidence | null } | null
}

/** Sheet order: A2Z step, then the sheet's question number, then plan order for rows added from the plan. */
export function sheetOrder(p: { step: number; source_key: string; planned_week: number | null; plan_order: number | null }) {
  const q = /^a2z:q(\d+)$/.exec(p.source_key)
  const within = q ? Number(q[1]) : 100_000 + (p.planned_week ?? 99) * 1_000 + (p.plan_order ?? 0)
  return p.step * 1_000_000 + within
}

export function toProblem(r: ProblemRow): Problem {
  return {
    id: r.id,
    step: r.step,
    topic: r.topic,
    title: r.title,
    difficulty: r.difficulty,
    leetcode_url: r.leetcode_url,
    gfg_url: r.gfg_url,
    tuf_url: r.tuf_url,
    status: r.status,
    planned_week: r.planned_week,
    plan_order: r.plan_order,
    note: r.note,
    interval_step: r.revision_state?.interval_step ?? null,
    next_due: r.revision_state?.next_due ?? null,
    confidence: r.revision_state?.confidence ?? null,
  }
}

/** Striver A2Z steps: the Topic filter. The sheet's topic column is the Subtopic. */
export const STEP_NAMES: Record<number, string> = {
  1: 'Basics',
  2: 'Sorting',
  3: 'Arrays',
  4: 'Binary Search',
  5: 'Strings',
  6: 'Linked List',
  7: 'Recursion',
  8: 'Bit Manipulation',
  9: 'Stack and Queue',
  10: 'Sliding Window and Two Pointers',
  11: 'Heaps',
  12: 'Greedy',
  13: 'Binary Trees',
  14: 'Binary Search Trees',
  15: 'Graphs',
  16: 'Dynamic Programming',
  17: 'Tries',
  18: 'Strings (Advanced)',
}

export const stepName = (step: number) => STEP_NAMES[step] ?? `Step ${step}`

export const problemsKey = ['problems'] as const

export function useProblems() {
  return useQuery({
    queryKey: problemsKey,
    queryFn: async () => {
      const rows = unwrap(
        await supabase
          .from('problems')
          .select(
            'id, source_key, step, topic, title, difficulty, leetcode_url, gfg_url, tuf_url, status, planned_week, plan_order, note, revision_state(interval_step, next_due, confidence)',
          )
          .returns<ProblemRow[]>(),
      )
      return [...rows].sort((a, b) => sheetOrder(a) - sheetOrder(b)).map(toProblem)
    },
  })
}

export async function fetchAttempts(problemId: string): Promise<Attempt[]> {
  return unwrap(
    await supabase
      .from('attempts')
      .select('id, kind, outcome, day, done_at, minutes')
      .eq('problem_id', problemId)
      .order('done_at', { ascending: true })
      .returns<Attempt[]>(),
  )
}

export function useSaveNote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; note: string }) => patchRow('problems', v.id, { note: v.note || null }),
    onSuccess: (_d, v) => {
      qc.setQueryData<Problem[]>(problemsKey, (list) => list?.map((p) => (p.id === v.id ? { ...p, note: v.note || null } : p)))
      qc.invalidateQueries({ queryKey: planKey })
    },
  })
}

export type ProblemLinks = Partial<Pick<Problem, 'leetcode_url' | 'gfg_url' | 'tuf_url'>>

/** Set or clear a problem's LeetCode, GFG and TUF links. */
export function useSaveProblemLinks() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; links: ProblemLinks }) => patchRow('problems', v.id, v.links),
    onSuccess: (_d, v) => {
      qc.setQueryData<Problem[]>(problemsKey, (list) => list?.map((p) => (p.id === v.id ? { ...p, ...v.links } : p)))
      qc.invalidateQueries({ queryKey: planKey })
    },
  })
}

/** Mark any problem done (or log a revision), planned today or not. The server dates it. */
export function useLogProblem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; outcome: Attempt['outcome'] }) => {
      const { error } = await supabase.rpc('log_outcome', { p_problem_id: v.id, p_outcome: v.outcome, p_date: devDate() })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => Promise.all([problemsKey, ['attempts'], planKey].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  })
}

export function useUndoLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (attemptId: string) => {
      const { error } = await supabase.rpc('undo_attempt', { p_attempt_id: attemptId })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => Promise.all([problemsKey, ['attempts'], planKey].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  })
}

// ------------------------------------------------------------------ solutions

export interface Solution {
  id: string
  language: string
  code: string
  revision_note: string | null
  created_at: string
}

export function useSolutions(problemId: string) {
  return useQuery({
    queryKey: ['solutions', problemId],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('solutions')
          .select('id, language, code, revision_note, created_at')
          .eq('problem_id', problemId)
          .order('created_at', { ascending: false })
          .returns<Solution[]>(),
      ),
  })
}

export function useAddSolution() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { problemId: string; code: string; language: string }) =>
      unwrap(await supabase.from('solutions').insert({ problem_id: v.problemId, code: v.code, language: v.language }).select('id')),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['solutions', v.problemId] }),
  })
}

export function useDeleteSolution() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; problemId: string }) => deleteRow('solutions', v.id),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['solutions', v.problemId] }),
  })
}

// ------------------------------------------------------------------ prep

export type PrepStatus = 'todo' | 'done' | 'skipped'
export interface Star {
  situation?: string
  task?: string
  action?: string
  result?: string
}
export interface Prep {
  id: string
  track: string
  title: string
  planned_week: number | null
  plan_order: number | null
  status: PrepStatus
  done_on: string | null
  confidence: Confidence | null
  notes: string | null
  body: Star
  notes_url?: string | null
  video_url?: string | null
  github_url?: string | null
}

export const TRACKS = [
  'CS',
  'LLD Foundations',
  'LLD Practice',
  'HLD Fundamentals',
  'HLD Design',
  'Behavioral',
  'Job Prep',
  'Mocks',
] as const

export const prepKey = ['prep_items'] as const

export function usePrepItems() {
  return useQuery({
    queryKey: prepKey,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('prep_items')
          .select('id, track, title, planned_week, plan_order, status, done_on, confidence, notes, body, notes_url, video_url, github_url')
          .order('planned_week', { ascending: true, nullsFirst: false })
          .order('plan_order', { ascending: true })
          .returns<Prep[]>(),
      ),
  })
}

/** Done/undone goes through the engine so tonight's list on Today stays in step. */
export function useTogglePrep() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; done: boolean }) => {
      const { error } = await supabase.rpc('complete_prep', { p_item_id: v.id, p_done: v.done, p_date: todayIST() })
      if (error) throw new Error(error.message)
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: prepKey })
      const prev = qc.getQueryData<Prep[]>(prepKey)
      qc.setQueryData<Prep[]>(prepKey, (list) =>
        list?.map((p) => (p.id === v.id ? { ...p, status: v.done ? 'done' : 'todo', done_on: v.done ? todayIST() : null } : p)),
      )
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(prepKey, ctx.prev),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: prepKey })
      qc.invalidateQueries({ queryKey: planKey })
    },
  })
}

export function useSavePrep() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; patch: Partial<Pick<Prep, 'notes' | 'body' | 'confidence' | 'notes_url' | 'video_url' | 'github_url'>> }) =>
      patchRow('prep_items', v.id, v.patch),
    onSuccess: (_d, v) =>
      qc.setQueryData<Prep[]>(prepKey, (list) => list?.map((p) => (p.id === v.id ? { ...p, ...v.patch } : p))),
  })
}

// ------------------------------------------------------------------ applications

export const STAGES = ['Shortlisted', 'Applied', 'OA', 'Interviewing', 'Offer', 'Closed'] as const
export type Stage = (typeof STAGES)[number]
export const ENTRY_TYPES = ['manual', 'automated'] as const
export type EntryType = (typeof ENTRY_TYPES)[number]
export const CLOSED_REASONS = ['Rejected', 'No response', 'Withdrawn', 'Declined offer', 'Accepted offer', 'Not relevant'] as const
export type ClosedReason = (typeof CLOSED_REASONS)[number]

export interface Application {
  id: string
  company: string
  role: string | null
  source: string | null
  contact: string | null
  stage: Stage
  applied_on: string | null
  next_step: string | null
  next_step_on: string | null
  notes: string | null
  entry_type: EntryType
  job_url: string | null
  location: string | null
  match_score: number | null
  match_notes: string | null
  referral: boolean
  resume_version: string | null
  oa_on: string | null
  interview_on: string | null
  offer_on: string | null
  closed_on: string | null
  closed_reason: ClosedReason | null
  /** Why the owner marked it Not relevant; the job scan reads it */
  relevance_note: string | null
  company_id: string | null
  resume_id: string | null
}
/** Stage dates are stamped by the database trigger; the client never sends them. */
export type ApplicationDraft = Omit<Application, 'id' | 'oa_on' | 'interview_on' | 'offer_on' | 'closed_on'>

export const applicationsKey = ['applications'] as const

export function useApplications() {
  return useQuery({
    queryKey: applicationsKey,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('applications')
          .select(
            'id, company, role, source, contact, stage, applied_on, next_step, next_step_on, notes, entry_type, job_url, location, match_score, match_notes, referral, resume_version, oa_on, interview_on, offer_on, closed_on, closed_reason, relevance_note, company_id, resume_id',
          )
          .order('next_step_on', { ascending: true, nullsFirst: false })
          .order('created_at', { ascending: false })
          .returns<Application[]>(),
      ),
  })
}

export function useSaveApplication() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id?: string; draft: ApplicationDraft }) =>
      v.id
        ? patchRow('applications', v.id, v.draft)
        : unwrap(await supabase.from('applications').insert(v.draft).select('id')),
    onSettled: () => qc.invalidateQueries({ queryKey: applicationsKey }),
  })
}

export function useDeleteApplication() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => deleteRow('applications', id),
    onSettled: () => qc.invalidateQueries({ queryKey: applicationsKey }),
  })
}

// ------------------------------------------------------------------ progress (engine.progress)

export interface Replan {
  kind: 'move_checkpoint' | 'pull_forward'
  week: number
  backlog: number
  target: number
  checkpoint?: string
  from?: string
  to?: string
  topic?: string
  count?: number
  from_week?: number
  to_week?: number
  accepted_at?: string
}

export interface ProgressWeek {
  week_no: number
  start_date: string
  target_new: number
  done_new: number
  revisions: number
  hours: number
  contest_rank: number | null
  notes: string | null
  reviewed_at: string | null
  checkpoint_date: string | null
  replan: Replan | null
}

export interface ProgressData {
  date: string
  plan_week: number
  review_week: number | null
  streak: number
  totals: { done: number; todo: number; skipped: number; mastered: number; new_logged: number }
  weeks: ProgressWeek[]
  topics: { topic: string; step: number; done: number; total: number }[]
  checkpoints: { title: string; due_on: string; original_due_on: string; met_on: string | null; days_left: number }[]
  replan: Replan | null
}

export const progressKey = ['progress'] as const

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

// Edits and deletes go through POST functions, not PATCH or DELETE requests: some networks
// (office proxies, antivirus HTTPS scanning) drop those methods. See migration 0010.
type EditableTable = 'problems' | 'prep_items' | 'applications' | 'companies' | 'resumes'

function patchRow(table: EditableTable, id: string, patch: object): Promise<string> {
  return call<string>('patch_row', { p_table: table, p_id: id, p_patch: patch })
}

function deleteRow(table: 'applications' | 'resumes' | 'solutions', id: string): Promise<string> {
  return call<string>('delete_row', { p_table: table, p_id: id })
}

export function useProgress() {
  return useQuery({ queryKey: progressKey, queryFn: () => call<ProgressData>('progress', { p_date: devDate() }) })
}

export interface ReviewInput {
  week: number
  contest_rank: number | null
  hours: number | null
  notes: string
}

export function useSaveReview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: ReviewInput) =>
      call('save_review', {
        p_week: v.week,
        p_contest_rank: v.contest_rank,
        p_hours: v.hours,
        p_notes: v.notes,
        p_date: devDate(),
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: progressKey }),
  })
}

export function useAcceptReplan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (week: number) => call<Replan>('accept_replan', { p_week: week }),
    onSettled: () => {
      for (const key of [progressKey, planKey, problemsKey]) qc.invalidateQueries({ queryKey: key })
    },
  })
}

// ------------------------------------------------------------------ companies

export interface Company {
  id: string
  name: string
  category: string | null
  careers_url: string | null
  remote_friendly: boolean
  priority: 1 | 2 | 3
  excluded: boolean
  notes: string | null
}
export type CompanyPatch = Partial<Pick<Company, 'careers_url' | 'priority' | 'excluded' | 'notes' | 'remote_friendly'>>

export const companiesKey = ['companies'] as const

export function useCompanies() {
  return useQuery({
    queryKey: companiesKey,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('companies')
          .select('id, name, category, careers_url, remote_friendly, priority, excluded, notes')
          .order('priority')
          .order('name')
          .returns<Company[]>(),
      ),
  })
}

export function useSaveCompany() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; patch: CompanyPatch }) =>
      patchRow('companies', v.id, v.patch),
    onMutate: (v) => {
      qc.setQueryData<Company[]>(companiesKey, (list) => list?.map((c) => (c.id === v.id ? { ...c, ...v.patch } : c)))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: companiesKey }),
  })
}

/** Job-board searches for one company, tuned to ~2.5 years: entry and associate levels, no senior titles. */
export function companySearchLinks(name: string) {
  const q = encodeURIComponent(name)
  const kw = encodeURIComponent(`${name} software engineer NOT senior NOT staff NOT lead NOT principal`)
  return {
    linkedin: `https://www.linkedin.com/jobs/search/?keywords=${kw}&f_E=2%2C3&sortBy=DD`,
    naukri: `https://www.naukri.com/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-jobs?k=${q}&experience=3`,
    search: `https://www.google.com/search?q=${encodeURIComponent(`${name} careers software engineer`)}`,
  }
}

// ------------------------------------------------------------------ resumes

export interface Resume {
  id: string
  name: string
  kind: 'master' | 'tailored'
  target: string | null
  overleaf_url: string | null
  pdf_url: string | null
  changes: string | null
  status: 'draft' | 'approved' | 'retired'
  created_at: string
}
export type ResumeDraft = Omit<Resume, 'id' | 'created_at'>

export const resumesKey = ['resumes'] as const

export function useResumes() {
  return useQuery({
    queryKey: resumesKey,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('resumes')
          .select('id, name, kind, target, overleaf_url, pdf_url, changes, status, created_at')
          .order('kind')
          .order('created_at', { ascending: false })
          .returns<Resume[]>(),
      ),
  })
}

export function useSaveResume() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id?: string; draft: ResumeDraft }) =>
      v.id
        ? patchRow('resumes', v.id, v.draft)
        : unwrap(await supabase.from('resumes').insert(v.draft).select('id')),
    onSettled: () => qc.invalidateQueries({ queryKey: resumesKey }),
  })
}

export function useDeleteResume() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => deleteRow('resumes', id),
    onSettled: () => qc.invalidateQueries({ queryKey: resumesKey }),
  })
}

// ------------------------------------------------------------------ automation and the weekly coach

export const TASKS = [
  { task: 'nightly_close', label: 'Nightly close', when: '00:05', where: 'Supabase', daily: true },
  { task: 'morning_email', label: 'Morning email', when: '05:42', where: 'claude.ai', daily: true },
  { task: 'nudge', label: '9:30 PM nudge', when: '21:30', where: 'claude.ai', daily: true },
  { task: 'job_scan', label: 'Job scan', when: '07:00', where: 'Claude desktop', daily: true },
  { task: 'weekly_coach', label: 'Weekly coach', when: 'Sun 19:00', where: 'claude.ai', daily: false },
  { task: 'solution_notes', label: 'Solution notes', when: 'Sun 18:00', where: 'Claude desktop', daily: false },
] as const
export type TaskName = (typeof TASKS)[number]['task']

export interface TaskRun {
  task: TaskName
  date: string
  status: 'ok' | 'sent' | 'skipped' | 'error'
  message: string | null
  at: string
}
export interface AutomationData {
  today: string
  runs: TaskRun[]
  cron: { schedule: string; active: boolean; last_run: string | null; last_status: string | null } | null
  scan_from: string | null
  /** First day each task ever reported. A task with no entry has not been set up. */
  first_runs?: Partial<Record<TaskName, string>>
}

export function useAutomation(days = 14) {
  return useQuery({ queryKey: ['automation', days], queryFn: () => call<AutomationData>('automation', { p_days: days }) })
}

export interface Suggestion {
  id: string
  kind: 'revision_boost' | 'match_weights' | 'note'
  week_no: number | null
  title: string
  body: string | null
  payload: Record<string, unknown>
  status: 'proposed' | 'accepted' | 'dismissed'
  created_at: string
}

export const suggestionsKey = ['suggestions'] as const

export function useSuggestions() {
  return useQuery({
    queryKey: suggestionsKey,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('suggestions')
          .select('id, kind, week_no, title, body, payload, status, created_at')
          .order('created_at', { ascending: false })
          .limit(30)
          .returns<Suggestion[]>(),
      ),
  })
}

export function useDecideSuggestion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; accept: boolean }) => call('decide_suggestion', { p_id: v.id, p_accept: v.accept }),
    onSettled: () => {
      for (const key of [suggestionsKey, problemsKey, ['job_settings']]) qc.invalidateQueries({ queryKey: key })
    },
  })
}

export interface JobSettings {
  scan_from: string | null
  experience_years: number
  max_years_required: number
  min_ctc_lpa: number | null
  locations: string
  titles: string[]
  weights: Record<string, number>
  daily_target: number
  /** Standard form answers, question to answer. Kept in the database, not in the code. */
  answers?: Record<string, string>
}

export function useJobSettings() {
  return useQuery({
    queryKey: ['job_settings'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('job_settings')
          .select('scan_from, experience_years, max_years_required, min_ctc_lpa, locations, titles, weights, daily_target, answers')
          .maybeSingle()
          .returns<JobSettings | null>(),
      ),
  })
}

export type JobSettingsPatch = Partial<Pick<JobSettings, 'min_ctc_lpa' | 'daily_target' | 'max_years_required' | 'scan_from'>>

/** Edit the scan settings the app may change (weights change only through a coach suggestion). RLS limits it to your row. */
export function useSaveJobSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: JobSettingsPatch) => call<null>('patch_job_settings', { p_patch: patch }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['job_settings'] }),
  })
}
