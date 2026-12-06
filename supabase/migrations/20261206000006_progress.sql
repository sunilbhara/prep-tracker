-- M5: Progress screen, Sunday review and re-plan.
--   progress(date)        everything the Progress screen shows, as one JSON document
--   save_review(...)      the 2-minute Sunday review: contest rank, hours, notes
--   accept_replan(week)   one-tap accept of the re-plan suggestion for a reviewed week
-- Re-plan rules (brief): behind by more than one week's target -> move the next checkpoint a week;
-- ahead (no backlog) -> pull the first topic of the week after next into next week.

alter table public.weeks add column replan jsonb;  -- accepted re-plan for this week's review

-- ---------------------------------------------------------------- rollover keeps reviewed hours

create or replace function engine.rollover(uid uuid, d date) returns void
language plpgsql set search_path = '' as $$
declare
  c record;
  w int := engine.plan_week(d);
begin
  if exists (select 1 from public.days where user_id = uid and date = d and rolled_over_at is not null) then
    return;
  end if;

  insert into public.catch_up (user_id, problem_id, added_on)
  select uid, i.problem_id, d
  from public.day_items i join public.problems p on p.id = i.problem_id
  where i.user_id = uid and i.date = d and i.kind = 'solve' and i.done_at is null and p.status = 'todo'
  on conflict do nothing;

  select * into c from engine.day_counts(uid, d);
  insert into public.days as x (user_id, date, day_type, done_count, minutes, rolled_over_at)
  values (uid, d, engine.day_type(uid, d), c.new_done + c.rev_done, c.minutes, now())
  on conflict (user_id, date) do update
    set day_type = coalesce(x.day_type, excluded.day_type),
        done_count = excluded.done_count, minutes = excluded.minutes, rolled_over_at = excluded.rolled_over_at;

  perform engine.trim_catch_up(uid, d);

  if w between 1 and 16 then
    update public.weeks wk set
      done_new = s.new_done, revisions = s.rev_done,
      -- hours entered in the Sunday review win over logged minutes
      hours = case when wk.reviewed_at is null then round(s.minutes / 60.0, 1) else wk.hours end
    from (
      select count(*) filter (where kind = 'new') as new_done,
             count(*) filter (where kind = 'revision') as rev_done,
             coalesce(sum(minutes), 0) as minutes
      from public.attempts
      where user_id = uid and day between engine.week_start(w) and engine.week_start(w) + 6
    ) s
    where wk.user_id = uid and wk.week_no = w;
  end if;
end $$;

-- ---------------------------------------------------------------- review week

/** The week to review on d: the current week on its Sunday, otherwise the week that just ended. Null before W1 ends. */
create function engine.review_week(d date) returns int
language sql stable set search_path = '' as $$
  select nullif(greatest(case when extract(isodow from d) = 7 then engine.plan_week(d) else engine.plan_week(d) - 1 end, 0), 0)
$$;

-- ---------------------------------------------------------------- re-plan suggestion

/**
 * Suggestion for the review of week w, or null.
 *   backlog = planned problems up to week w still todo (includes the catch-up pile).
 *   backlog > week w's target -> move_checkpoint: next unmet checkpoint due on/after week w's end, +7 days.
 *   backlog = 0               -> pull_forward: first topic of week w+2 (plan order) into week w+1.
 * Null once a re-plan for w has been accepted.
 */
create function engine.replan_suggestion(uid uuid, w int) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  wk public.weeks;
  backlog int;
  cp public.checkpoints;
  t text;
  n int;
begin
  if w is null or w not between 1 and 16 then return null; end if;
  select * into wk from public.weeks where user_id = uid and week_no = w;
  if not found or wk.replan is not null then return null; end if;

  select count(*) into backlog from public.problems
  where user_id = uid and status = 'todo' and planned_week <= w;

  if wk.target_new > 0 and backlog > wk.target_new then
    select * into cp from public.checkpoints
    where user_id = uid and met_on is null and due_on >= engine.week_start(w) + 6
    order by due_on limit 1;
    if not found then return null; end if;
    return jsonb_build_object(
      'kind', 'move_checkpoint', 'week', w, 'backlog', backlog, 'target', wk.target_new,
      'checkpoint_id', cp.id, 'checkpoint', cp.title, 'from', cp.due_on, 'to', cp.due_on + 7);
  end if;

  if backlog = 0 and w + 2 <= 16 then
    select p.topic into t from public.problems p
    where p.user_id = uid and p.status = 'todo' and p.planned_week = w + 2
    order by p.plan_order limit 1;
    if t is null then return null; end if;
    select count(*) into n from public.problems
    where user_id = uid and status = 'todo' and planned_week = w + 2 and topic = t;
    return jsonb_build_object(
      'kind', 'pull_forward', 'week', w, 'backlog', 0, 'target', wk.target_new,
      'topic', t, 'count', n, 'from_week', w + 2, 'to_week', w + 1);
  end if;

  return null;
end $$;

/** Apply the current suggestion for week w and record it on the week. */
create function engine.accept_replan(uid uuid, w int) returns jsonb
language plpgsql set search_path = '' as $$
declare
  s jsonb := engine.replan_suggestion(uid, w);
begin
  if s is null then
    raise exception 'Nothing to re-plan for week %', w using errcode = '22023';
  end if;

  if s ->> 'kind' = 'move_checkpoint' then
    update public.checkpoints set due_on = (s ->> 'to')::date
      where id = (s ->> 'checkpoint_id')::uuid and user_id = uid;
    update public.weeks set checkpoint_date = (s ->> 'to')::date
      where user_id = uid and checkpoint_date = (s ->> 'from')::date;
  else
    update public.problems set planned_week = (s ->> 'to_week')::int
      where user_id = uid and status = 'todo' and planned_week = (s ->> 'from_week')::int and topic = s ->> 'topic';
  end if;

  s := s || jsonb_build_object('accepted_at', now());
  update public.weeks set replan = s where user_id = uid and week_no = w;
  return s;
end $$;

-- ---------------------------------------------------------------- review

create function engine.save_review(uid uuid, w int, rank int, hrs numeric, note text, d date) returns void
language plpgsql set search_path = '' as $$
begin
  if w is null or w not between 1 and least(engine.plan_week(d), 16) then
    raise exception 'Week % cannot be reviewed yet', w using errcode = '22023';
  end if;
  if rank is not null and rank < 1 then
    raise exception 'Contest rank must be positive' using errcode = '22023';
  end if;
  if hrs is not null and (hrs < 0 or hrs > 168) then
    raise exception 'Hours must be between 0 and 168' using errcode = '22023';
  end if;
  update public.weeks
    set contest_rank = rank, hours = coalesce(hrs, hours), notes = nullif(btrim(note), ''), reviewed_at = now()
  where user_id = uid and week_no = w;
  if not found then
    raise exception 'Week % not found', w using errcode = 'P0002';
  end if;
end $$;

-- ---------------------------------------------------------------- progress

create function engine.progress(uid uuid, d date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'date', d,
    'plan_week', engine.plan_week(d),
    'review_week', engine.review_week(d),
    'streak', engine.streak(uid, d),
    'totals', (
      select jsonb_build_object(
        'done', count(*) filter (where status = 'done'),
        'todo', count(*) filter (where status = 'todo'),
        'skipped', count(*) filter (where status = 'skipped'),
        'mastered', (select count(*) from public.revision_state r where r.user_id = uid and r.interval_step = 4),
        'new_logged', (select count(*) from public.attempts a where a.user_id = uid and a.kind = 'new'))
      from public.problems where user_id = uid),
    'weeks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'week_no', wk.week_no, 'start_date', wk.start_date, 'target_new', wk.target_new,
        'done_new', s.new_done, 'revisions', s.rev_done, 'hours', wk.hours,
        'contest_rank', wk.contest_rank, 'notes', wk.notes, 'reviewed_at', wk.reviewed_at,
        'checkpoint_date', wk.checkpoint_date, 'replan', wk.replan) order by wk.week_no)
      from public.weeks wk
      cross join lateral (
        select count(*) filter (where a.kind = 'new') as new_done,
               count(*) filter (where a.kind = 'revision') as rev_done
        from public.attempts a
        where a.user_id = uid and a.day between wk.start_date and wk.start_date + 6
      ) s
      where wk.user_id = uid), '[]'),
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object('topic', t.topic, 'step', t.step, 'done', t.done, 'total', t.total)
                       order by t.step, t.topic)
      from (
        select topic, min(step) as step,
               count(*) filter (where status = 'done') as done,
               count(*) filter (where status <> 'skipped') as total
        from public.problems where user_id = uid group by topic
      ) t), '[]'),
    'checkpoints', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', k.title, 'due_on', k.due_on, 'original_due_on', k.original_due_on,
        'met_on', k.met_on, 'days_left', k.due_on - d) order by k.original_due_on)
      from public.checkpoints k where k.user_id = uid), '[]'),
    'replan', engine.replan_suggestion(uid, engine.review_week(d))
  )
$$;

-- ---------------------------------------------------------------- public RPC

create function public.progress(p_date date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return engine.progress(engine.current_uid(), coalesce(p_date, engine.today()));
end $$;

create function public.save_review(p_week int, p_contest_rank int default null, p_hours numeric default null,
                                   p_notes text default null, p_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform engine.save_review(engine.current_uid(), p_week, p_contest_rank, p_hours, p_notes, coalesce(p_date, engine.today()));
end $$;

create function public.accept_replan(p_week int) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return engine.accept_replan(engine.current_uid(), p_week);
end $$;

revoke all on all functions in schema engine from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['public.progress(date)', 'public.save_review(int, int, numeric, text, date)',
                           'public.accept_replan(int)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
