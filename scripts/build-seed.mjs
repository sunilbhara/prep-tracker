// Build supabase/seed.sql from the Google Sheet CSV exports in data/ plus the 16-week plan.
// Usage: npm run seed:build
// The generated SQL is idempotent: re-running it updates catalog fields (titles, links, plan)
// but never overwrites progress (status, notes, revision state, attempts).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCsv } from './csv.mjs'
import { CHECKPOINTS, PLAN, REVISION_WEEK_BY_STEP, STEPS, TOPIC_FIX } from './plan-data.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PLAN_START = Date.UTC(2026, 11, 7)
const TUF = 'https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2/'

function readData(name) {
  // Sheets downloads sometimes end up as name.csv.csv
  for (const f of [`${name}.csv`, `${name}.csv.csv`]) {
    const p = join(root, 'data', f)
    if (existsSync(p)) return parseCsv(readFileSync(p, 'utf8').replace(/^﻿/, ''))
  }
  throw new Error(`data/${name}.csv not found`)
}

const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10)
const weekDay = (week, day) => isoDay(PLAN_START + ((week - 1) * 7 + day) * 86_400_000)
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const url = (s) => (/^https?:\/\//.test(clean(s)) ? clean(s) : null)

function sheetDate(s) {
  s = clean(s)
  if (!s || s === '-') return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

// ------------------------------------------------------------------ Striver sheet
const sheet = readData('striver')
const header = sheet[0].map((h) => clean(h).toLowerCase())
const col = (name) => {
  const i = header.findIndex((h) => h.startsWith(name))
  if (i < 0) throw new Error(`Column "${name}" missing in striver.csv; header: ${header.join(' | ')}`)
  return i
}
const C = {
  topic: col('topic'), q: col('q no'), title: col('problem'), lc: col('leetcode'), gfg: col('gfg'),
  art: col('artical'), status: col('status'), diff: col('difficulty'), pattern: col('pattern'),
  solved: col('solved on'), conf: col('confidence'), next: col('next revision'),
}

// The sheet's link cells are =HYPERLINK(url, IMAGE(...)), which a CSV export drops.
// data/striver-links.json holds those URLs by sheet row, read from the sheet itself.
const linksPath = join(root, 'data', 'striver-links.json')
const sheetLinks = existsSync(linksPath) ? JSON.parse(readFileSync(linksPath, 'utf8')) : {}

// Question pages for rows the sheet links only to the sheet itself (matched against TUF's sitemap).
const tufLinks = JSON.parse(readFileSync(join(root, 'data', 'tuf-links.json'), 'utf8'))

const problems = []
const byQ = new Map()
let topic = ''
sheet.slice(1).forEach((r, i) => {
  const title = clean(r[C.title])
  if (!title) return
  if (clean(r[C.topic])) topic = clean(r[C.topic])
  const t = TOPIC_FIX[topic] ?? topic
  const step = STEPS[t]
  if (!step) throw new Error(`Unknown topic "${topic}" on row ${i + 2}`)
  const q = Number(clean(r[C.q])) || null
  const sheetRow = i + 2
  const statusRaw = clean(r[C.status]).toLowerCase()
  const status = statusRaw === 'done' || statusRaw === 'revision' ? 'done' : statusRaw === 'not required' ? 'skipped' : 'todo'
  const diffRaw = clean(r[C.diff])
  const patternRaw = clean(r[C.pattern])
  const conf = Number(clean(r[C.conf])) || null
  const art = clean(r[C.art])
  const p = {
    source_key: q ? `a2z:q${q}` : `a2z:${slug(t)}:${slug(title)}`,
    step,
    topic: t,
    title,
    difficulty: ['Easy', 'Medium', 'Hard'].includes(diffRaw) ? diffRaw : null,
    leetcode_url: url(r[C.lc]) ?? sheetLinks[sheetRow]?.lc ?? null,
    gfg_url: url(r[C.gfg]) ?? sheetLinks[sheetRow]?.gfg ?? null,
    tuf_url: url(art) ?? sheetLinks[sheetRow]?.art ?? TUF,
    status,
    planned_week: null,
    plan_order: null,
    pattern: patternRaw && !url(patternRaw) && patternRaw.split(' ').length <= 4 ? patternRaw : null,
    note: patternRaw && (url(patternRaw) || patternRaw.split(' ').length > 4) ? patternRaw : null,
    is_theory: sheetRow <= 9 || /theory|introduction|representation/i.test(title),
    dup_group: null,
    confidence: conf && conf >= 1 && conf <= 3 ? conf : null,
    revision_flag: statusRaw === 'revision',
    solved_on: sheetDate(r[C.solved]),
    next_revision: sheetDate(r[C.next]),
    sheet_order: sheetRow,
  }
  problems.push(p)
  if (q) byQ.set(q, p)
})

// ------------------------------------------------------------------ plan
let added = 0
for (const [weekStr, items] of Object.entries(PLAN)) {
  const week = Number(weekStr)
  items.forEach((it, idx) => {
    let p
    if (it.q) {
      p = byQ.get(it.q)
      if (!p) throw new Error(`Plan W${week}: sheet Q${it.q} not found`)
      if (p.status !== 'todo') console.warn(`note: W${week} Q${it.q} "${p.title}" is already ${p.status}`)
    } else {
      p = {
        // The key ignores a "(DP-n)" suffix, so numbering a title never creates a new row.
        source_key: `a2z:${slug(it.topic)}:${slug(it.title.replace(/\s*\(DP[- ]?\d+\)$/, ''))}`,
        step: STEPS[it.topic],
        topic: it.topic,
        title: it.title,
        difficulty: null,
        leetcode_url: null,
        gfg_url: null,
        tuf_url: TUF,
        status: 'todo',
        pattern: null,
        note: null,
        is_theory: !!it.theory,
        dup_group: null,
        confidence: null,
        revision_flag: false,
        solved_on: null,
        next_revision: null,
        sheet_order: 10_000 + added,
      }
      if (!p.step) throw new Error(`Unknown topic ${it.topic}`)
      problems.push(p)
      added++
    }
    p.planned_week = week
    p.plan_order = week * 1000 + idx + 1
    p.difficulty = p.difficulty ?? it.difficulty
    if (it.lc && !p.leetcode_url) p.leetcode_url = `https://leetcode.com/problems/${it.lc}/`
    if (it.gfg && !p.gfg_url) p.gfg_url = `https://www.geeksforgeeks.org/${it.gfg}`
    if (it.dup) p.dup_group = it.dup
  })
}

// Sheet rows still todo but not in the plan would never be scheduled.
const orphans = problems.filter((p) => p.status === 'todo' && !p.planned_week)
if (orphans.length) throw new Error(`Todo problems missing from the plan: ${orphans.map((p) => p.title).join('; ')}`)
for (const p of problems) {
  if (!p.difficulty) {
    console.warn(`note: no difficulty for "${p.title}", using Medium`)
    p.difficulty = 'Medium'
  }
}
const keys = new Set()
for (const p of problems) {
  if (keys.has(p.source_key)) throw new Error(`Duplicate source_key ${p.source_key}`)
  keys.add(p.source_key)
}

// ------------------------------------------------------------------ revision seeding
// "Revision" rows: due on the seed day. Done rows with no history: spread over Weeks 8-12,
// one topic group per week, evenly across that week's days in sheet order.
const groups = new Map()
for (const p of problems) {
  p.rev_step = null
  p.rev_due = null
  if (p.status !== 'done' || p.is_theory) continue
  if (p.revision_flag) {
    p.rev_step = 0
    p.confidence = p.confidence ?? 1
    continue
  }
  if (p.next_revision) {
    p.rev_step = 2
    p.rev_due = p.next_revision
    continue
  }
  const week = REVISION_WEEK_BY_STEP[p.step]
  if (!week) continue
  if (!groups.has(week)) groups.set(week, [])
  groups.get(week).push(p)
}
for (const [week, list] of groups) {
  list.sort((a, b) => a.sheet_order - b.sheet_order)
  list.forEach((p, i) => {
    p.rev_step = 2 // next clean revision moves to 21 days, then Mastered
    p.rev_due = weekDay(week, Math.floor((i * 7) / list.length))
  })
}

// ------------------------------------------------------------------ prep tracker
const TRACKS = { 'CS Fundamentals': 'CS' }
const prepRows = readData('prep')
const ph = prepRows[0].map((h) => clean(h).toLowerCase())
const pc = (name) => ph.findIndex((h) => h.startsWith(name))
const P_ = { track: pc('track'), item: pc('item'), week: pc('planned week'), status: pc('status'), done: pc('done on'), conf: pc('confidence'), notes: pc('notes') }
const prep = []
const prepOrder = new Map()
for (const r of prepRows.slice(1)) {
  const title = clean(r[P_.item])
  if (!title) continue
  const trackRaw = clean(r[P_.track])
  const track = TRACKS[trackRaw] ?? trackRaw
  const week = Number(clean(r[P_.week]).replace(/^W/i, '')) || null
  const n = (prepOrder.get(week) ?? 0) + 1
  prepOrder.set(week, n)
  const st = clean(r[P_.status]).toLowerCase()
  prep.push({
    source_key: `prep:${slug(track)}:${slug(title)}`,
    track,
    title,
    planned_week: week,
    plan_order: (week ?? 99) * 1000 + n,
    status: st === 'done' ? 'done' : st === 'skipped' || st === 'not required' ? 'skipped' : 'todo',
    done_on: sheetDate(r[P_.done]),
    confidence: Number(clean(r[P_.conf])) || null,
    notes: clean(r[P_.notes]) || null,
  })
}

// ------------------------------------------------------------------ weeks
const weeks = Array.from({ length: 16 }, (_, i) => {
  const w = i + 1
  const start = weekDay(w, 0)
  const end = weekDay(w, 6)
  const cp = CHECKPOINTS.find(([, d]) => d >= start && d <= end)
  return {
    week_no: w,
    start_date: start,
    target_new: problems.filter((p) => p.planned_week === w).length,
    checkpoint_date: cp ? cp[1] : null,
  }
})

for (const p of problems) if (p.tuf_url === TUF && tufLinks[p.source_key]) p.tuf_url = tufLinks[p.source_key]

// ------------------------------------------------------------------ SQL
const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]))
const data = {
  problems: problems.map((p) =>
    pick(p, ['source_key', 'step', 'topic', 'title', 'difficulty', 'leetcode_url', 'gfg_url', 'tuf_url', 'status',
      'planned_week', 'plan_order', 'pattern', 'note', 'is_theory', 'dup_group', 'confidence', 'rev_step', 'rev_due', 'solved_on'])),
  prep,
  weeks,
  checkpoints: CHECKPOINTS.map(([source_key, due_on, title]) => ({ source_key, due_on, title })),
}
const json = JSON.stringify(data)
if (json.includes('$seed$')) throw new Error('data contains the dollar-quote tag')

const sql = `-- GENERATED by scripts/build-seed.mjs from data/*.csv. Do not edit; run \`npm run seed:build\`.
-- Idempotent. Runs for the owner (engine.app_config.owner_email) once that account exists.
-- Problems: ${problems.length} (${problems.filter((p) => p.status === 'done').length} done, ${problems.filter((p) => p.status === 'todo').length} todo, ${problems.filter((p) => p.status === 'skipped').length} skipped; ${added} added from the plan)
-- Prep items: ${prep.length}

create or replace function engine.seed(uid uuid, seed_day date default engine.today()) returns jsonb
language plpgsql set search_path = '' as $fn$
declare
  data jsonb := $seed$${json}$seed$;
  n_problems int; n_rev int; n_prep int;
begin
  insert into public.problems as t (user_id, source_key, step, topic, title, difficulty, leetcode_url, gfg_url,
    tuf_url, status, planned_week, plan_order, pattern, note, is_theory, dup_group, done_on)
  select uid, x.source_key, x.step, x.topic, x.title, x.difficulty, x.leetcode_url, x.gfg_url, x.tuf_url, x.status,
         x.planned_week, x.plan_order, x.pattern, x.note, x.is_theory, x.dup_group, x.solved_on
  from jsonb_to_recordset(data -> 'problems') as x(source_key text, step int, topic text, title text, difficulty text,
    leetcode_url text, gfg_url text, tuf_url text, status text, planned_week int, plan_order int, pattern text,
    note text, is_theory boolean, dup_group text, solved_on date)
  on conflict (user_id, source_key) do update set
    step = excluded.step, topic = excluded.topic, title = excluded.title, difficulty = excluded.difficulty,
    leetcode_url = coalesce(excluded.leetcode_url, t.leetcode_url), gfg_url = coalesce(excluded.gfg_url, t.gfg_url),
    tuf_url = case when t.tuf_url is null or t.tuf_url like '%a2z%' then excluded.tuf_url else t.tuf_url end,
    pattern = coalesce(t.pattern, excluded.pattern), note = coalesce(t.note, excluded.note),
    is_theory = excluded.is_theory, dup_group = excluded.dup_group;
  get diagnostics n_problems = row_count;

  insert into public.revision_state (problem_id, user_id, interval_step, next_due, confidence)
  select p.id, uid, x.rev_step, coalesce(x.rev_due, seed_day), x.confidence
  from jsonb_to_recordset(data -> 'problems') as x(source_key text, rev_step int, rev_due date, confidence int)
  join public.problems p on p.user_id = uid and p.source_key = x.source_key
  where x.rev_step is not null and p.status = 'done'
  on conflict (problem_id) do nothing;
  get diagnostics n_rev = row_count;

  insert into public.prep_items as t (user_id, source_key, track, title, planned_week, plan_order, status, done_on,
    confidence, notes)
  select uid, x.source_key, x.track, x.title, x.planned_week, x.plan_order, x.status, x.done_on, x.confidence, x.notes
  from jsonb_to_recordset(data -> 'prep') as x(source_key text, track text, title text, planned_week int,
    plan_order int, status text, done_on date, confidence int, notes text)
  on conflict (user_id, source_key) do update set
    track = excluded.track, title = excluded.title, planned_week = excluded.planned_week,
    plan_order = excluded.plan_order, notes = coalesce(t.notes, excluded.notes);
  get diagnostics n_prep = row_count;

  insert into public.weeks as t (user_id, week_no, start_date, target_new, checkpoint_date)
  select uid, x.week_no, x.start_date, x.target_new, x.checkpoint_date
  from jsonb_to_recordset(data -> 'weeks') as x(week_no int, start_date date, target_new int, checkpoint_date date)
  on conflict (user_id, week_no) do update set
    start_date = excluded.start_date, target_new = excluded.target_new,
    checkpoint_date = coalesce(t.checkpoint_date, excluded.checkpoint_date);

  insert into public.checkpoints (user_id, source_key, due_on, original_due_on, title)
  select uid, x.source_key, x.due_on, x.due_on, x.title
  from jsonb_to_recordset(data -> 'checkpoints') as x(source_key text, due_on date, title text)
  on conflict (user_id, source_key) do update set title = excluded.title;

  -- New rows get their week from the plan; the engine then puts todo problems in study order.
  -- Existing rows keep their week, so re-running the seed never undoes a re-plan.
  perform engine.reorder_plan(uid);

  return jsonb_build_object('problems', n_problems, 'revision_state_added', n_rev, 'prep_items', n_prep);
end
$fn$;

revoke all on function engine.seed(uuid, date) from public, anon, authenticated;

do $$
declare uid uuid;
begin
  select id into uid from auth.users where lower(email) = (select lower(owner_email) from engine.app_config);
  if uid is null then
    raise notice 'Owner account does not exist yet. Sign in once, then run supabase/seed.sql again.';
    return;
  end if;
  raise notice 'seed: %', engine.seed(uid);
end $$;
`
writeFileSync(join(root, 'supabase', 'seed.sql'), sql)

const by = (k) => problems.reduce((m, p) => ((m[p[k]] = (m[p[k]] ?? 0) + 1), m), {})
console.log(`problems ${problems.length}`, by('status'), `added ${added}`)
console.log('planned per week', Object.fromEntries(weeks.map((w) => [`W${w.week_no}`, w.target_new])))
console.log('revisions seeded', problems.filter((p) => p.rev_step !== null).length,
  Object.fromEntries([...groups].map(([w, l]) => [`W${w}`, l.length])), 'due on seed day', problems.filter((p) => p.revision_flag && p.rev_step !== null).length)
console.log(`prep ${prep.length}`, 'theory rows', problems.filter((p) => p.is_theory).length)
console.log('wrote supabase/seed.sql')
