-- M6: one call for the daily email (5:42 AM IST) and the 9:30 PM nudge.
-- The email runs from a claude.ai scheduled task through the Supabase connector (role postgres),
-- so the entry point lives in the private engine schema and is not exposed by the API:
--   select engine.email_plan();              -- today in IST
--   select engine.email_plan('2026-12-07');  -- a given day

/** The owner's user id (the only account allowed to sign up). */
create function engine.owner_uid() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u
  where lower(u.email) = (select lower(owner_email) from engine.app_config)
$$;

/** Small payload for days before the plan starts. */
create function engine.before_start(uid uuid, d date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'date', d,
    'before_start', true,
    'starts_on', engine.plan_start(),
    'days_to_start', engine.plan_start() - d,
    'first_day', (
      select coalesce(jsonb_agg(jsonb_build_object('title', p.title, 'topic', p.topic, 'difficulty', p.difficulty)
                                order by p.planned_week, p.plan_order), '[]')
      from (select * from public.problems
            where user_id = uid and status = 'todo' and planned_week = 1
            order by plan_order limit 3) p),
    'due_revisions', (select count(*) from public.revision_state r
                      where r.user_id = uid and r.next_due <= engine.plan_start()))
$$;

create or replace function public.today_plan(p_date date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := engine.current_uid();
  d date := coalesce(p_date, engine.today());
begin
  if d < engine.plan_start() then
    return engine.before_start(uid, d);
  end if;
  return engine.today_plan(uid, d);
end $$;

/**
 * today_plan for the owner plus what the email needs:
 *   logged: {new, revisions, prep}  items logged on the day so far
 *   nudge:  true when the day has a plan and nothing is logged (send the 9:30 PM nudge)
 *   app_url
 */
create function engine.email_plan(d date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := engine.owner_uid();
  day date := coalesce(d, engine.today());
  plan jsonb;
  c record;
  planned int;
begin
  if uid is null then
    raise exception 'Owner account not found' using errcode = 'P0002';
  end if;
  if day < engine.plan_start() then
    return engine.before_start(uid, day)
      || jsonb_build_object('nudge', false, 'app_url', 'https://cadence-prep.netlify.app');
  end if;

  plan := engine.today_plan(uid, day);
  select * into c from engine.day_counts(uid, day);
  planned := jsonb_array_length(plan -> 'solve') + jsonb_array_length(plan -> 'revise')
           + jsonb_array_length(plan -> 'catch_up' -> 'items');
  return plan || jsonb_build_object(
    'logged', jsonb_build_object(
      'new', c.new_done,
      'revisions', c.rev_done,
      'prep', (select count(*) from public.prep_items p where p.user_id = uid and p.done_on = day)),
    'nudge', plan ->> 'day_type' <> 'off' and planned > 0 and c.new_done + c.rev_done = 0,
    'app_url', 'https://cadence-prep.netlify.app');
end $$;

revoke all on function engine.owner_uid(), engine.before_start(uuid, date), engine.email_plan(date)
  from public, anon, authenticated;

-- Comeback easy win: early in the plan nothing is Mastered and every confidence-3 problem is
-- already due, so the strict rule found nothing (seen in the M6 simulation). Still prefer one
-- not due yet, but accept a due confidence-3 revision, then fall back to an Easy problem already solved.
create or replace function engine.materialize(uid uuid, d date) returns void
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
    -- Mastered or confidence 3, preferring one not due yet; a due one still counts.
    select r.problem_id into easy
    from public.revision_state r
    where r.user_id = uid and (r.interval_step = 4 or r.confidence = 3)
      and not exists (select 1 from public.day_items i where i.user_id = uid and i.date = d and i.problem_id = r.problem_id)
    order by (r.next_due is null or r.next_due > d) desc,
             (select max(a.done_at) from public.attempts a where a.problem_id = r.problem_id) nulls first, r.updated_at
    limit 1;
    -- None yet (early in the plan): an Easy problem already solved, from the earliest step.
    if easy is null then
      select p.id into easy
      from public.problems p join public.revision_state r on r.problem_id = p.id
      where p.user_id = uid and p.status = 'done' and p.difficulty = 'Easy'
        and not exists (select 1 from public.day_items i where i.user_id = uid and i.date = d and i.problem_id = p.id)
      order by p.step, p.source_key
      limit 1;
    end if;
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
