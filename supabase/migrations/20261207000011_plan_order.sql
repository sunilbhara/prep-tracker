-- Plan order and daily Hard limit (feedback from day 1).
-- 1. New problems follow the A2Z sequence topic by topic: DP, then Graphs, then Tries, Heaps,
--    Greedy, and the remaining problems last. Inside a topic the sheet order is kept, since each
--    problem builds on the one before it. Weekly targets stay the same size.
-- 2. A day holds at most 3 Hard problems (new and revisions together) and at most 2 Hard revisions.
-- 3. Checkpoints follow the new order.

/** Topic group in the study order: DP, Graphs, Tries, Heaps, Greedy, then everything else. */
create function engine.topic_rank(topic text) returns int
language sql immutable set search_path = '' as $$
  select case
    when topic like 'DP%' then 1
    when topic like 'Graph%' then 2
    when topic = 'Tries' then 3
    when topic like 'Heap%' then 4
    when topic like 'Greedy%' then 5
    else 6
  end
$$;

/**
 * Re-order the todo problems into the study order. Each week keeps the number of todo
 * problems it had; problems already solved keep their week. Safe to run again.
 */
create function engine.reorder_plan(uid uuid) returns int
language plpgsql set search_path = '' as $$
declare n int;
begin
  with sizes as (
    select planned_week as week, count(*) as n,
           sum(count(*)) over (order by planned_week) as upto
    from public.problems
    where user_id = uid and status = 'todo' and planned_week is not null
    group by planned_week
  ),
  ordered as (
    select id, row_number() over (order by engine.topic_rank(topic), planned_week, plan_order, source_key) as rn
    from public.problems
    where user_id = uid and status = 'todo' and planned_week is not null
  ),
  placed as (
    select o.id, s.week, o.rn
    from ordered o
    join lateral (select week from sizes where upto >= o.rn order by week limit 1) s on true
  )
  update public.problems p
     set planned_week = x.week, plan_order = x.week * 1000 + x.rn
    from placed x
   where p.id = x.id and (p.planned_week, p.plan_order) is distinct from (x.week, x.week * 1000 + x.rn);
  get diagnostics n = row_count;

  update public.weeks w
     set target_new = (select count(*) from public.problems p where p.user_id = uid and p.planned_week = w.week_no)
   where w.user_id = uid;
  return n;
end $$;

revoke all on function engine.topic_rank(text), engine.reorder_plan(uuid) from public, anon, authenticated;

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
  hard_solve int; hard_rev int; hard_left int;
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

  -- Hard problems a day: at most 3 across new and revisions, and at most 2 revisions, so a day
  -- is never all Hard. At least 1 Hard revision a day while any is due, so they still drain.
  -- The rest stay due and come first on the next days.
  select count(*) filter (where i.kind = 'solve' and p.difficulty = 'Hard'),
         count(*) filter (where i.kind = 'revise' and p.difficulty = 'Hard')
    into hard_solve, hard_rev
  from public.day_items i join public.problems p on p.id = i.problem_id
  where i.user_id = uid and i.date = d;
  hard_left := greatest(least(2, greatest(1, 3 - hard_solve)) - hard_rev, 0);

  -- Revise: due revisions, oldest first, then lowest confidence, within the Hard limit.
  insert into public.day_items (user_id, date, kind, position, problem_id)
  select uid, d, 'revise', pos + row_number() over (order by x.next_due, x.confidence nulls first, x.step, x.plan_order), x.problem_id
  from (
    select r.problem_id, r.next_due, r.confidence, p.step, p.plan_order, p.difficulty,
           row_number() over (partition by p.difficulty = 'Hard'
                              order by r.next_due, r.confidence nulls first, p.step, p.plan_order) as nth
    from public.revision_state r join public.problems p on p.id = r.problem_id
    where r.user_id = uid and r.next_due <= d
      and not exists (select 1 from public.day_items i where i.user_id = uid and i.date = d and i.problem_id = r.problem_id)
  ) x
  where x.difficulty <> 'Hard' or x.nth <= hard_left
  order by x.next_due, x.confidence nulls first, x.step, x.plan_order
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

-- Checkpoints in the new order (only rows still on their original dates move).
update public.checkpoints set source_key = 'dp', title = 'DP done', due_on = '2026-12-27', original_due_on = '2026-12-27'
 where source_key = 'heaps-greedy' and met_on is null and due_on = original_due_on;
update public.checkpoints set source_key = 'graphs', title = 'Graphs done', due_on = '2027-01-10', original_due_on = '2027-01-10'
 where source_key = 'dp-graphs' and met_on is null and due_on = original_due_on;
insert into public.checkpoints (user_id, source_key, due_on, original_due_on, title)
select user_id, 'tries-heaps-greedy', '2027-01-24', '2027-01-24', 'Tries, Heaps and Greedy done'
from public.checkpoints where source_key = 'graphs'
on conflict (user_id, source_key) do nothing;
update public.weeks w set checkpoint_date = k.due_on
  from public.checkpoints k
 where k.user_id = w.user_id and k.due_on between w.start_date and w.start_date + 6;
update public.weeks w set checkpoint_date = null
 where not exists (select 1 from public.checkpoints k
                   where k.user_id = w.user_id and k.due_on between w.start_date and w.start_date + 6);

select engine.reorder_plan(u.id) from auth.users u
 where exists (select 1 from public.problems p where p.user_id = u.id);
