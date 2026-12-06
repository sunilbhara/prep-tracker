-- Cadence engine: the single source of truth for what to do today.
-- Internal functions live in schema `engine` (not exposed by the API) and take an explicit user id.
-- Public RPC wrappers at the bottom resolve the user from the JWT and never accept a user id.

-- ================================================================ helpers

create function engine.plan_start() returns date
language sql stable set search_path = '' as $$ select plan_start from engine.app_config $$;

/** Current date in the owner's timezone (IST). Tests and simulations may pin it: set cadence.today = 'YYYY-MM-DD'. */
create function engine.today() returns date
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('cadence.today', true), '')::date,
                  (now() at time zone (select timezone from engine.app_config))::date)
$$;

/** Plan week = floor((date - 2026-12-07)/7) + 1 */
create function engine.plan_week(d date) returns int
language sql stable set search_path = '' as $$
  select floor((d - engine.plan_start()) / 7.0)::int + 1
$$;

create function engine.week_start(w int) returns date
language sql stable set search_path = '' as $$ select engine.plan_start() + (w - 1) * 7 $$;

/** Revision intervals in days, indexed by interval_step 0..3. Step 4 = Mastered. */
create function engine.interval_days(step int) returns int
language sql immutable set search_path = '' as $$
  select (array[1, 3, 7, 21])[step + 1]
$$;

/** Resolve the caller: the signed-in user, or the owner when called with the service role (email script, cron). */
create function engine.current_uid() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null and coalesce(auth.role(), '') = 'service_role' then
    select u.id into uid from auth.users u
    where lower(u.email) = (select lower(owner_email) from engine.app_config);
  end if;
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  return uid;
end $$;

-- ================================================================ day facts

/** Items logged on a day: new problems, revisions, total. */
create function engine.day_counts(uid uuid, d date, out new_done int, out rev_done int, out minutes int)
language sql stable set search_path = '' as $$
  select count(*) filter (where kind = 'new')::int,
         count(*) filter (where kind = 'revision')::int,
         coalesce(sum(a.minutes), 0)::int
  from public.attempts a where a.user_id = uid and a.day = d
$$;

/**
 * Day type for d.
 *   preset (light/off set in advance) wins; a fixed plan keeps its type;
 *   otherwise from yesterday: nothing logged -> comeback, below minimum -> light, else normal.
 *   Minimum = 3 items, or yesterday's whole plan if it was smaller. Yesterday off -> normal.
 */
create function engine.day_type(uid uuid, d date) returns text
language plpgsql stable set search_path = '' as $$
declare
  today_row public.days;
  y public.days;
  c record;
  planned int;
begin
  select * into today_row from public.days where user_id = uid and date = d;
  if today_row.preset or today_row.materialized_at is not null then
    return coalesce(today_row.day_type, 'normal');
  end if;
  if d - 1 < engine.plan_start() then
    return 'normal';
  end if;
  select * into y from public.days where user_id = uid and date = d - 1;
  if y.day_type = 'off' then
    return 'normal';
  end if;
  select * into c from engine.day_counts(uid, d - 1);
  planned := coalesce(y.planned_count, 3);
  if planned = 0 then
    return 'normal';
  elsif c.new_done + c.rev_done = 0 then
    return 'comeback';
  elsif c.new_done + c.rev_done < least(3, planned) then
    return 'light';
  end if;
  return 'normal';
end $$;

/** True when yesterday had a plan and nothing was logged ("Don't miss two days in a row."). */
create function engine.yesterday_zero(uid uuid, d date) returns boolean
language plpgsql stable set search_path = '' as $$
declare y public.days; c record;
begin
  if d - 1 < engine.plan_start() then return false; end if;
  select * into y from public.days where user_id = uid and date = d - 1;
  if y.day_type = 'off' or y.planned_count = 0 then return false; end if;
  select * into c from engine.day_counts(uid, d - 1);
  return c.new_done + c.rev_done = 0;
end $$;

/**
 * Streak: consecutive days with >= 1 new problem or >= 2 revisions.
 * A light day keeps it with any logged item; an off day is skipped; a zero day breaks it.
 * Today counts once it qualifies, otherwise counting starts from yesterday.
 */
create function engine.streak(uid uuid, d date) returns int
language plpgsql stable set search_path = '' as $$
declare
  cur date := d;
  n int := 0;
  c record;
  dt text;
  ok boolean;
  is_first boolean := true;
begin
  for i in 1..500 loop
    select day_type into dt from public.days where user_id = uid and date = cur;
    if dt = 'off' then
      cur := cur - 1; is_first := false; continue;
    end if;
    select * into c from engine.day_counts(uid, cur);
    ok := c.new_done >= 1 or c.rev_done >= 2 or (dt = 'light' and c.new_done + c.rev_done >= 1);
    if ok then
      n := n + 1;
    elsif not is_first then
      exit;
    end if;
    is_first := false;
    cur := cur - 1;
  end loop;
  return n;
end $$;

-- ================================================================ capacity

/**
 * Capacity for a day.
 *   Mon/Tue/Thu/Fri 3 new + 4 revisions; Wed 2 new + timed set; Sat 6 new; Sun 0 new + 6 revisions.
 *   Light: 2 revisions if any are due, else 1 new. Comeback: half capacity, at most 2 new.
 *   Catch-up: Friday night 3, Saturday morning 5 (comeback 1, light/off 0).
 *   Tonight (prep): spread the week's remaining items over the days left until Saturday.
 */
create function engine.capacity(uid uuid, d date, dt text,
  out cap_new int, out cap_rev int, out cap_catchup int, out timed_set boolean)
language plpgsql stable set search_path = '' as $$
declare dow int := extract(isodow from d);
begin
  timed_set := dow = 3;
  cap_new := case dow when 3 then 2 when 6 then 6 when 7 then 0 else 3 end;
  cap_rev := case dow when 7 then 6 else 4 end;
  cap_catchup := case dow when 5 then 3 when 6 then 5 else 0 end;

  if dt = 'off' then
    cap_new := 0; cap_rev := 0; cap_catchup := 0; timed_set := false;
  elsif dt = 'light' then
    timed_set := false; cap_catchup := 0;
    if exists (select 1 from public.revision_state r where r.user_id = uid and r.next_due <= d) then
      cap_new := 0; cap_rev := 2;
    else
      cap_new := least(cap_new, 1); cap_rev := 0;
      if cap_new = 0 then cap_rev := 2; end if;  -- Sunday light: revisions only
    end if;
  elsif dt = 'comeback' then
    timed_set := false;
    cap_new := least(2, cap_new);
    cap_rev := ceil(cap_rev / 2.0)::int;
    cap_catchup := least(cap_catchup, 1);
  end if;
end $$;

-- ================================================================ materialize

/**
 * Fix the plan for a day in day_items, topping up to capacity. Idempotent: once a day is
 * materialized it is left alone (rematerialize() resets the unlogged part).
 */
create function engine.materialize(uid uuid, d date) returns void
language plpgsql set search_path = '' as $$
declare
  dt text;
  cap record;
  pw int := engine.plan_week(d);
  dow int := extract(isodow from d);
  n_solve int; n_rev int; n_catch int;
  done_solve int; done_rev int; done_catch int; done_tonight int;
  rev_slots int;
  tonight_n int;
  pos int;
  easy uuid;
begin
  if exists (select 1 from public.days where user_id = uid and date = d and materialized_at is not null) then
    return;
  end if;

  dt := engine.day_type(uid, d);
  select * into cap from engine.capacity(uid, d, dt);

  select count(*) filter (where kind = 'solve' and done_at is not null),
         count(*) filter (where kind = 'revise' and done_at is not null),
         count(*) filter (where kind = 'catchup' and done_at is not null),
         count(*) filter (where kind = 'tonight' and done_at is not null),
         coalesce(max(position), 0)
    into done_solve, done_rev, done_catch, done_tonight, pos
  from public.day_items where user_id = uid and date = d;

  -- Solve: next todo problems in plan order up to this week, skipping the catch-up pile.
  insert into public.day_items (user_id, date, kind, position, problem_id)
  select uid, d, 'solve', pos + row_number() over (order by p.planned_week, p.plan_order), p.id
  from public.problems p
  where p.user_id = uid and p.status = 'todo'
    and p.planned_week is not null and p.planned_week <= pw
    and not exists (select 1 from public.catch_up c where c.problem_id = p.id and c.status = 'pending')
    and not exists (select 1 from public.day_items i where i.user_id = uid and i.date = d and i.problem_id = p.id)
  order by p.planned_week, p.plan_order
  limit greatest(cap.cap_new - done_solve, 0);
  get diagnostics n_solve = row_count;
  pos := pos + n_solve;

  -- Unused new slots on a normal day (nothing left in the plan) become 3 revisions each.
  rev_slots := cap.cap_rev - done_rev;
  if dt = 'normal' and done_solve = 0 then
    rev_slots := rev_slots + 3 * greatest(cap.cap_new - n_solve, 0);
  end if;

  -- Comeback: open with one easy win (Mastered or confidence 3), least recently seen.
  if dt = 'comeback' and done_rev = 0 and rev_slots > 0 then
    select r.problem_id into easy
    from public.revision_state r
    where r.user_id = uid and (r.interval_step = 4 or r.confidence = 3)
      and (r.next_due is null or r.next_due > d)
      and not exists (select 1 from public.day_items i where i.user_id = uid and i.date = d and i.problem_id = r.problem_id)
    order by (select max(a.done_at) from public.attempts a where a.problem_id = r.problem_id) nulls first, r.updated_at
    limit 1;
    if easy is not null then
      -- position 0: the easy win opens the list
      insert into public.day_items (user_id, date, kind, position, problem_id, easy_win)
      values (uid, d, 'revise', 0, easy, true);
      rev_slots := rev_slots - 1;
    end if;
  end if;

  -- Revise: due revisions, oldest first, then lowest confidence.
  insert into public.day_items (user_id, date, kind, position, problem_id)
  select uid, d, 'revise', pos + row_number() over (order by r.next_due, r.confidence nulls first, p.step, p.plan_order), r.problem_id
  from public.revision_state r join public.problems p on p.id = r.problem_id
  where r.user_id = uid and r.next_due <= d
    and not exists (select 1 from public.day_items i where i.user_id = uid and i.date = d and i.problem_id = r.problem_id)
  order by r.next_due, r.confidence nulls first, p.step, p.plan_order
  limit greatest(rev_slots, 0);
  get diagnostics n_rev = row_count;
  pos := pos + n_rev;

  -- Catch-up pile: Friday night and Saturday morning, oldest first.
  insert into public.day_items (user_id, date, kind, position, problem_id)
  select uid, d, 'catchup', pos + row_number() over (order by c.added_on, p.planned_week, p.plan_order), c.problem_id
  from public.catch_up c join public.problems p on p.id = c.problem_id
  where c.user_id = uid and c.status = 'pending' and p.status = 'todo'
    and not exists (select 1 from public.day_items i where i.user_id = uid and i.date = d and i.problem_id = c.problem_id)
  order by c.added_on, p.planned_week, p.plan_order
  limit greatest(cap.cap_catchup - done_catch, 0);
  get diagnostics n_catch = row_count;
  pos := pos + n_catch;

  -- Tonight: prep items, spreading this week's remainder over the days left until Saturday.
  if dt not in ('off', 'light') and dow <= 6 then
    select ceil(count(*)::numeric / (7 - dow))::int into tonight_n
    from public.prep_items pi
    where pi.user_id = uid and pi.status = 'todo' and pi.planned_week <= pw;
    if dt = 'comeback' then tonight_n := least(tonight_n, 1); end if;
    insert into public.day_items (user_id, date, kind, position, prep_item_id)
    select uid, d, 'tonight', pos + row_number() over (order by pi.planned_week, pi.plan_order), pi.id
    from public.prep_items pi
    where pi.user_id = uid and pi.status = 'todo' and pi.planned_week <= pw
      and not exists (select 1 from public.day_items i where i.user_id = uid and i.date = d and i.prep_item_id = pi.id)
    order by pi.planned_week, pi.plan_order
    limit greatest(tonight_n - done_tonight, 0);
  end if;

  insert into public.days as x (user_id, date, day_type, planned_count, materialized_at)
  values (uid, d, dt,
          (select count(*) from public.day_items i where i.user_id = uid and i.date = d and i.kind <> 'tonight'),
          now())
  on conflict (user_id, date) do update
    set day_type = excluded.day_type, planned_count = excluded.planned_count, materialized_at = excluded.materialized_at;
end $$;

/** Drop the unlogged part of a day's plan and build it again (after a day-type change). */
create function engine.rematerialize(uid uuid, d date) returns void
language plpgsql set search_path = '' as $$
begin
  delete from public.day_items where user_id = uid and date = d and done_at is null;
  update public.days set materialized_at = null where user_id = uid and date = d;
  perform engine.materialize(uid, d);
end $$;

-- ================================================================ trimming

/**
 * Keep the catch-up pile at <= 8. Trim in order, recording the reason:
 *   1. Easy problems in topics >= 90% done
 *   2. Theory-only rows
 *   3. Mediums with a near-duplicate already solved
 * Never trims Hard problems (so never Hard Graph/DP); revisions and prep items are never in the pile.
 */
create function engine.trim_catch_up(uid uuid, d date) returns int
language plpgsql set search_path = '' as $$
declare
  excess int;
  trimmed int := 0;
  rule int;
  reason text;
  r record;
begin
  select count(*) - 8 into excess from public.catch_up where user_id = uid and status = 'pending';
  if excess <= 0 then return 0; end if;

  for rule in 1..3 loop
    reason := case rule
      when 1 then 'Easy, topic at least 90% done'
      when 2 then 'Theory-only row'
      else 'Medium with a near-duplicate already solved' end;
    for r in
      select c.id, c.problem_id
      from public.catch_up c join public.problems p on p.id = c.problem_id
      where c.user_id = uid and c.status = 'pending'
        and case rule
          when 1 then p.difficulty = 'Easy' and (
            select count(*) filter (where q.status = 'done')::numeric / nullif(count(*) filter (where q.status <> 'skipped'), 0)
            from public.problems q where q.user_id = uid and q.topic = p.topic) >= 0.9
          when 2 then p.is_theory and p.difficulty <> 'Hard'
          else p.difficulty = 'Medium' and p.dup_group is not null and exists (
            select 1 from public.problems q
            where q.user_id = uid and q.dup_group = p.dup_group and q.id <> p.id and q.status = 'done')
        end
      order by p.planned_week desc nulls first, p.plan_order desc
    loop
      exit when trimmed >= excess;
      update public.catch_up set status = 'trimmed', trim_reason = reason, resolved_on = d where id = r.id;
      update public.problems set status = 'skipped' where id = r.problem_id;
      trimmed := trimmed + 1;
    end loop;
    exit when trimmed >= excess;
  end loop;
  return trimmed;
end $$;

-- ================================================================ rollover

/**
 * Close a day (nightly at 00:05 IST for yesterday). Idempotent.
 * Unfinished Solve items go to the catch-up pile (never to tomorrow). Writes the days row,
 * trims the pile if needed and refreshes the week's totals.
 */
create function engine.rollover(uid uuid, d date) returns void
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
      done_new = s.new_done, revisions = s.rev_done, hours = round(s.minutes / 60.0, 1)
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

/** Cron entry point: roll over yesterday for every user with a plan. */
create function engine.rollover_all() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  for uid in select distinct user_id from public.problems loop
    perform engine.rollover(uid, engine.today() - 1);
  end loop;
end $$;

-- ================================================================ logging

/**
 * Record an outcome for a problem.
 *   New problem: marked done, enters revision at the 1-day step.
 *   Revision: Clean -> next interval (after 21d -> Mastered); Struggled -> same interval again;
 *             Failed -> back to 1 day.
 * Confidence: Clean 3, Struggled 2, Failed 1.
 */
create function engine.log_outcome(uid uuid, pid uuid, outcome text, mins int, d date) returns jsonb
language plpgsql set search_path = '' as $$
declare
  p public.problems;
  rs public.revision_state;
  kind text;
  step int;
  due date;
  aid uuid;
  in_catchup boolean;
begin
  if outcome not in ('clean', 'struggled', 'failed') then
    raise exception 'Unknown outcome %', outcome using errcode = '22023';
  end if;
  select * into p from public.problems where id = pid and user_id = uid for update;
  if not found then
    raise exception 'Problem not found' using errcode = 'P0002';
  end if;
  select * into rs from public.revision_state where problem_id = pid;

  kind := case when p.status = 'done' and rs.problem_id is not null then 'revision' else 'new' end;

  if kind = 'new' then
    step := 0;
  elsif outcome = 'clean' then
    step := least(rs.interval_step + 1, 4);
  elsif outcome = 'struggled' then
    step := least(rs.interval_step, 3);
  else
    step := 0;
  end if;
  due := case when step = 4 then null else d + engine.interval_days(step) end;

  in_catchup := exists (select 1 from public.catch_up where problem_id = pid and status = 'pending');

  insert into public.attempts (user_id, problem_id, kind, outcome, day, minutes, prev)
  values (uid, pid, kind, outcome, d, mins, jsonb_build_object(
    'status', p.status, 'done_on', p.done_on, 'in_catchup', in_catchup,
    'state', case when rs.problem_id is null then null else jsonb_build_object(
      'interval_step', rs.interval_step, 'next_due', rs.next_due, 'confidence', rs.confidence) end))
  returning id into aid;

  insert into public.revision_state (problem_id, user_id, interval_step, next_due, confidence, updated_at)
  values (pid, uid, step, due, case outcome when 'clean' then 3 when 'struggled' then 2 else 1 end, now())
  on conflict (problem_id) do update
    set interval_step = excluded.interval_step, next_due = excluded.next_due,
        confidence = excluded.confidence, updated_at = now();

  update public.problems set status = 'done', done_on = coalesce(done_on, d) where id = pid;
  update public.day_items set done_at = now(), outcome = log_outcome.outcome
    where user_id = uid and date = d and problem_id = pid and done_at is null;
  update public.catch_up set status = 'done', resolved_on = d where problem_id = pid and status = 'pending';

  return jsonb_build_object('attempt_id', aid, 'kind', kind, 'problem_id', pid, 'outcome', outcome,
    'interval_step', step, 'next_due', due);
end $$;

/** Undo an attempt. Only the latest attempt of a problem can be undone. */
create function engine.undo_attempt(uid uuid, aid uuid) returns void
language plpgsql set search_path = '' as $$
declare
  a public.attempts;
  s jsonb;
begin
  select * into a from public.attempts where id = aid and user_id = uid;
  if not found then
    raise exception 'Attempt not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.attempts where problem_id = a.problem_id and done_at > a.done_at) then
    raise exception 'Only the latest attempt can be undone' using errcode = '22023';
  end if;

  s := a.prev -> 'state';
  if s is null or s = 'null'::jsonb then
    delete from public.revision_state where problem_id = a.problem_id;
  else
    update public.revision_state set
      interval_step = (s ->> 'interval_step')::int,
      next_due = (s ->> 'next_due')::date,
      confidence = (s ->> 'confidence')::int,
      updated_at = now()
    where problem_id = a.problem_id;
  end if;

  update public.problems set status = a.prev ->> 'status', done_on = (a.prev ->> 'done_on')::date
    where id = a.problem_id;
  update public.day_items set done_at = null, outcome = null
    where user_id = uid and date = a.day and problem_id = a.problem_id;
  if (a.prev ->> 'in_catchup')::boolean then
    update public.catch_up set status = 'pending', resolved_on = null
      where problem_id = a.problem_id and status = 'done' and resolved_on = a.day;
  end if;
  delete from public.attempts where id = aid;
end $$;

create function engine.complete_prep(uid uuid, item uuid, done boolean, d date) returns void
language plpgsql set search_path = '' as $$
begin
  update public.prep_items
    set status = case when done then 'done' else 'todo' end,
        done_on = case when done then d end
  where id = item and user_id = uid;
  if not found then
    raise exception 'Prep item not found' using errcode = 'P0002';
  end if;
  update public.day_items set done_at = case when done then now() end, outcome = case when done then 'done' end
    where user_id = uid and date = d and prep_item_id = item;
end $$;

/** Set a day type in advance (light/off) or clear it (normal). Rebuilds the plan if already fixed. */
create function engine.set_day_type(uid uuid, d date, t text) returns void
language plpgsql set search_path = '' as $$
begin
  if t not in ('normal', 'light', 'off') then
    raise exception 'Day type must be normal, light or off' using errcode = '22023';
  end if;
  insert into public.days as x (user_id, date, day_type, preset)
  values (uid, d, case when t = 'normal' then null else t end, t <> 'normal')
  on conflict (user_id, date) do update set day_type = excluded.day_type, preset = excluded.preset;

  if t = 'normal' then
    -- let the natural rule decide again
    update public.days set materialized_at = null where user_id = uid and date = d;
  end if;
  if exists (select 1 from public.day_items where user_id = uid and date = d) then
    perform engine.rematerialize(uid, d);
  end if;
end $$;

-- ================================================================ today_plan

create function engine.problem_json(uid uuid, i public.day_items) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'title', p.title, 'topic', p.topic, 'step', p.step, 'difficulty', p.difficulty,
    'leetcode_url', p.leetcode_url, 'gfg_url', p.gfg_url, 'tuf_url', p.tuf_url, 'note', p.note,
    'planned_week', p.planned_week,
    'interval_step', r.interval_step, 'next_due', r.next_due, 'confidence', r.confidence,
    'easy_win', i.easy_win, 'done', i.done_at is not null, 'outcome', i.outcome,
    'attempt_id', (select a.id from public.attempts a where a.problem_id = p.id and a.day = i.date
                   order by a.done_at desc limit 1))
  from public.problems p left join public.revision_state r on r.problem_id = p.id
  where p.id = i.problem_id and p.user_id = uid
$$;

/**
 * The plan for a day as JSON. Rolls over yesterday if the nightly job has not, then fixes the plan.
 * Shape (stable, read by the email script):
 * { date, plan_week, plan_day, day_type, preset, timed_set, streak, yesterday_zero, message,
 *   capacity: {new, revise, catch_up}, week: {target, done_new, revisions},
 *   solve: [problem], revise: [problem], catch_up: {size, items: [problem]}, tonight: [prep],
 *   trimmed: [{title, reason, on}], checkpoint: {title, due_on, days_left} }
 */
create function engine.today_plan(uid uuid, d date) returns jsonb
language plpgsql set search_path = '' as $$
declare
  dt text;
  cap record;
  pw int := engine.plan_week(d);
  wk public.weeks;
  dy public.days;
  yz boolean;
begin
  -- close yesterday if the nightly job has not (only for days that are really over)
  if d - 1 >= engine.plan_start() and d <= engine.today() then
    perform engine.rollover(uid, d - 1);
  end if;
  perform engine.materialize(uid, d);

  select * into dy from public.days where user_id = uid and date = d;
  dt := dy.day_type;
  select * into cap from engine.capacity(uid, d, dt);
  select * into wk from public.weeks where user_id = uid and week_no = pw;
  yz := engine.yesterday_zero(uid, d);

  return jsonb_build_object(
    'date', d,
    'plan_week', pw,
    'plan_day', (d - engine.week_start(pw)) + 1,
    'day_type', dt,
    'preset', dy.preset,
    'timed_set', cap.timed_set,
    'streak', engine.streak(uid, d),
    'yesterday_zero', yz,
    'message', case when yz then 'Don''t miss two days in a row.' end,
    'capacity', jsonb_build_object('new', cap.cap_new, 'revise', cap.cap_rev, 'catch_up', cap.cap_catchup),
    'week', jsonb_build_object(
      'target', coalesce(wk.target_new, 0),
      'done_new', (select count(*) from public.attempts a where a.user_id = uid and a.kind = 'new'
                   and a.day between engine.week_start(pw) and d),
      'revisions', (select count(*) from public.attempts a where a.user_id = uid and a.kind = 'revision'
                   and a.day between engine.week_start(pw) and d)),
    'solve', coalesce((select jsonb_agg(engine.problem_json(uid, i) order by i.position)
                       from public.day_items i where i.user_id = uid and i.date = d and i.kind = 'solve'), '[]'),
    'revise', coalesce((select jsonb_agg(engine.problem_json(uid, i) order by i.position)
                        from public.day_items i where i.user_id = uid and i.date = d and i.kind = 'revise'), '[]'),
    'catch_up', jsonb_build_object(
      'size', (select count(*) from public.catch_up c where c.user_id = uid and c.status = 'pending'),
      'items', coalesce((select jsonb_agg(engine.problem_json(uid, i) order by i.position)
                         from public.day_items i where i.user_id = uid and i.date = d and i.kind = 'catchup'), '[]')),
    'tonight', coalesce((
      select jsonb_agg(jsonb_build_object('id', pi.id, 'track', pi.track, 'title', pi.title,
                                          'planned_week', pi.planned_week,
                                          'done', i.done_at is not null) order by i.position)
      from public.day_items i join public.prep_items pi on pi.id = i.prep_item_id
      where i.user_id = uid and i.date = d and i.kind = 'tonight'), '[]'),
    'trimmed', coalesce((
      select jsonb_agg(jsonb_build_object('title', p.title, 'reason', c.trim_reason, 'on', c.resolved_on)
                       order by c.resolved_on desc)
      from public.catch_up c join public.problems p on p.id = c.problem_id
      where c.user_id = uid and c.status = 'trimmed' and c.resolved_on > d - 7), '[]'),
    'checkpoint', (
      select jsonb_build_object('title', k.title, 'due_on', k.due_on, 'days_left', k.due_on - d)
      from public.checkpoints k where k.user_id = uid and k.due_on >= d and k.met_on is null
      order by k.due_on limit 1)
  );
end $$;

-- ================================================================ public RPC

create function public.today_plan(p_date date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return engine.today_plan(engine.current_uid(), coalesce(p_date, engine.today()));
end $$;

create function public.log_outcome(p_problem_id uuid, p_outcome text, p_minutes int default null, p_date date default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return engine.log_outcome(engine.current_uid(), p_problem_id, p_outcome, p_minutes, coalesce(p_date, engine.today()));
end $$;

create function public.undo_attempt(p_attempt_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform engine.undo_attempt(engine.current_uid(), p_attempt_id);
end $$;

create function public.complete_prep(p_item_id uuid, p_done boolean default true, p_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform engine.complete_prep(engine.current_uid(), p_item_id, p_done, coalesce(p_date, engine.today()));
end $$;

create function public.set_day_type(p_date date, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform engine.set_day_type(engine.current_uid(), p_date, p_type);
end $$;

create function public.rollover(p_date date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform engine.rollover(engine.current_uid(), p_date);
end $$;

-- Lock down: engine is internal; RPCs only for signed-in users and the service role.
revoke all on all functions in schema engine from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.today_plan(date)', 'public.log_outcome(uuid, text, int, date)', 'public.undo_attempt(uuid)',
    'public.complete_prep(uuid, boolean, date)', 'public.set_day_type(date, text)', 'public.rollover(date)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
