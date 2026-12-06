-- Engine: day types, capacity, revisions, catch-up, trimming, streak
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Tests own the data: drop any local owner account for this transaction (rolled back at the end).
delete from auth.users where lower(email) = (select lower(owner_email) from engine.app_config);

-- Shared fixtures for engine tests. Loaded by each test file via \ir.
-- Creates the owner user and a small catalog: 12 planned todo problems in W1, a few done ones in revision.

create or replace function pg_temp.setup() returns uuid language plpgsql as $$
declare uid uuid := '00000000-0000-0000-0000-0000000000a1';
begin
  insert into auth.users (id, email, aud, role, instance_id)
  values (uid, (select owner_email from engine.app_config), 'authenticated', 'authenticated',
          '00000000-0000-0000-0000-000000000000');

  -- W1 plan: 12 todo problems, mixed difficulty
  insert into public.problems (user_id, source_key, step, topic, title, difficulty, status, planned_week, plan_order)
  select uid, 'w1:' || g, 3, 'Array - Medium', 'W1 problem ' || g,
         (array['Easy', 'Medium', 'Hard'])[1 + g % 3], 'todo', 1, 1000 + g
  from generate_series(1, 12) g;
  -- W2 plan: 5 problems
  insert into public.problems (user_id, source_key, step, topic, title, difficulty, status, planned_week, plan_order)
  select uid, 'w2:' || g, 11, 'Heap - Medium', 'W2 problem ' || g, 'Medium', 'todo', 2, 2000 + g
  from generate_series(1, 5) g;
  -- Done problems with revision state: R1..R6 due in the past, M1 mastered
  insert into public.problems (user_id, source_key, step, topic, title, difficulty, status)
  select uid, 'rev:' || g, 4, 'BS on Answers', 'Revision ' || g, 'Medium', 'done'
  from generate_series(1, 6) g;
  insert into public.revision_state (problem_id, user_id, interval_step, next_due, confidence)
  select id, uid, 1, date '2026-12-01' + (split_part(source_key, ':', 2))::int, 2
  from public.problems where source_key like 'rev:%';
  insert into public.problems (user_id, source_key, step, topic, title, difficulty, status)
  values (uid, 'mastered:1', 6, 'Medium LL', 'Mastered one', 'Easy', 'done');
  insert into public.revision_state (problem_id, user_id, interval_step, next_due, confidence)
  select id, uid, 4, null, 3 from public.problems where source_key = 'mastered:1';

  insert into public.prep_items (user_id, source_key, track, title, planned_week, plan_order)
  values (uid, 'prep:1', 'CS', 'OOP', 1, 1001), (uid, 'prep:2', 'CS', 'SOLID', 1, 1002);
  insert into public.weeks (user_id, week_no, start_date, target_new)
  values (uid, 1, '2026-12-07', 12), (uid, 2, '2026-12-14', 5);
  insert into public.checkpoints (user_id, source_key, due_on, original_due_on, title)
  values (uid, 'cp1', '2027-01-03', '2027-01-03', 'Heaps, Greedy and backlog done');
  return uid;
end $$;

create or replace function pg_temp.pid(key text) returns uuid language sql as $$
  select id from public.problems where source_key = key
$$;

/** Log every unlogged problem item of a day with the given outcome. */
create or replace function pg_temp.log_all(uid uuid, d date, kinds text[], outcome text default 'clean')
returns int language plpgsql as $$
declare r record; n int := 0;
begin
  for r in select problem_id from public.day_items
           where user_id = uid and date = d and kind = any (kinds) and done_at is null and problem_id is not null
           order by position loop
    perform engine.log_outcome(uid, r.problem_id, outcome, 20, d);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function pg_temp.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000000a1'::uuid $$;
select pg_temp.setup();

-- ---------------------------------------------------------------- plan arithmetic
select is(engine.plan_week('2026-12-07'), 1, 'plan start is W1');
select is(engine.plan_week('2026-12-13'), 1, 'Sun 13 Dec is still W1');
select is(engine.plan_week('2027-01-03'), 4, '3 Jan is W4');
select is(engine.plan_week('2027-03-28'), 16, '28 Mar is W16');
select is(engine.interval_days(0), 1, 'first interval 1 day');
select is(engine.interval_days(3), 21, 'last interval 21 days');

-- ---------------------------------------------------------------- Mon 7 Dec: normal weekday
set local cadence.today = '2026-12-07';
create temp table plan_mon as select engine.today_plan(pg_temp.uid(), '2026-12-07') as j;

select is((select j ->> 'day_type' from plan_mon), 'normal', 'Mon: first plan day is normal');
select is((select jsonb_array_length(j -> 'solve') from plan_mon), 3, 'Mon: 3 new problems');
select is((select j -> 'solve' -> 0 ->> 'title' from plan_mon), 'W1 problem 1', 'Mon: Solve follows plan order');
select is((select jsonb_array_length(j -> 'revise') from plan_mon), 4, 'Mon: 4 revisions');
select is((select j -> 'revise' -> 0 ->> 'title' from plan_mon), 'Revision 1', 'Mon: oldest revision first');
select is((select jsonb_array_length(j -> 'tonight') from plan_mon), 1, 'Mon: 1 prep item tonight');
select is((select j -> 'week' ->> 'target' from plan_mon), '12', 'Mon: week target from weeks row');
select is((select j -> 'checkpoint' ->> 'title' from plan_mon), 'Heaps, Greedy and backlog done', 'Mon: next checkpoint');
select is((select (j ->> 'plan_day')::int from plan_mon), 1, 'Mon: plan day 1');
select is((select j -> 'solve' from engine.today_plan(pg_temp.uid(), '2026-12-07') j),
          (select j -> 'solve' from plan_mon), 'Mon: plan is stable across calls');
select is((select count(*)::int from public.day_items where date = '2026-12-07'), 8, 'Mon: 8 day items fixed once');

-- log: 2 new clean, 1 left; all revisions clean
select is((engine.log_outcome(pg_temp.uid(), pg_temp.pid('w1:1'), 'clean', 30, '2026-12-07')) ->> 'kind', 'new', 'new problem logs as new');
select is((select status from public.problems where source_key = 'w1:1'), 'done', 'new problem marked done');
select is((select interval_step from public.revision_state where problem_id = pg_temp.pid('w1:1')), 0, 'new problem enters at 1-day step');
select is((select next_due from public.revision_state where problem_id = pg_temp.pid('w1:1')), date '2026-12-08', 'new problem due tomorrow');
select is((select confidence from public.revision_state where problem_id = pg_temp.pid('w1:1')), 3, 'clean -> confidence 3');
select lives_ok($$select engine.log_outcome(pg_temp.uid(), pg_temp.pid('w1:2'), 'struggled', 40, '2026-12-07')$$, 'log second new');
select is(pg_temp.log_all(pg_temp.uid(), '2026-12-07', array['revise']), 4, 'log 4 revisions');
select is((select interval_step from public.revision_state where problem_id = pg_temp.pid('rev:1')), 2, 'revision clean: step 1 -> 2');
select is((select next_due from public.revision_state where problem_id = pg_temp.pid('rev:1')), date '2026-12-14', 'revision clean: due in 7 days');
select is((select count(*)::int from public.day_items where date = '2026-12-07' and done_at is not null), 6, 'Mon: 6 items marked done');
select is((select jsonb_array_length(j -> 'solve') from engine.today_plan(pg_temp.uid(), '2026-12-07') j), 3,
          'Mon: solve list keeps logged items (marked done)');
select is((select (j -> 'solve' -> 0 ->> 'done')::boolean from engine.today_plan(pg_temp.uid(), '2026-12-07') j), true,
          'Mon: logged item reports done');

-- outcome transitions on a scratch revision
select engine.log_outcome(pg_temp.uid(), pg_temp.pid('rev:6'), 'struggled', null, '2026-12-07');
select is((select interval_step from public.revision_state where problem_id = pg_temp.pid('rev:6')), 1, 'struggled keeps the interval');
select is((select next_due from public.revision_state where problem_id = pg_temp.pid('rev:6')), date '2026-12-10', 'struggled: same 3-day interval again');
select engine.log_outcome(pg_temp.uid(), pg_temp.pid('rev:6'), 'failed', null, '2026-12-07');
select is((select interval_step from public.revision_state where problem_id = pg_temp.pid('rev:6')), 0, 'failed resets to 1 day');
select is((select confidence from public.revision_state where problem_id = pg_temp.pid('rev:6')), 1, 'failed -> confidence 1');

-- undo restores previous state
select engine.undo_attempt(pg_temp.uid(), (select id from public.attempts where problem_id = pg_temp.pid('rev:6') order by done_at desc limit 1));
select is((select interval_step from public.revision_state where problem_id = pg_temp.pid('rev:6')), 1, 'undo restores interval');
select engine.undo_attempt(pg_temp.uid(), (select id from public.attempts where problem_id = pg_temp.pid('rev:6') order by done_at desc limit 1));
select is((select count(*)::int from public.attempts where problem_id = pg_temp.pid('rev:6')), 0, 'undo removes attempts');
select is((select interval_step from public.revision_state where problem_id = pg_temp.pid('rev:6')), 1, 'state back to seed after two undos');

-- mastering: clean from step 3
update public.revision_state set interval_step = 3 where problem_id = pg_temp.pid('rev:6');
select engine.log_outcome(pg_temp.uid(), pg_temp.pid('rev:6'), 'clean', null, '2026-12-07');
select is((select interval_step from public.revision_state where problem_id = pg_temp.pid('rev:6')), 4, 'clean after 21d -> Mastered');
select is((select next_due from public.revision_state where problem_id = pg_temp.pid('rev:6')), null::date, 'Mastered has no due date');
select engine.undo_attempt(pg_temp.uid(), (select id from public.attempts where problem_id = pg_temp.pid('rev:6') order by done_at desc limit 1));
update public.revision_state set interval_step = 1 where problem_id = pg_temp.pid('rev:6');

-- undo of a new problem
select engine.log_outcome(pg_temp.uid(), pg_temp.pid('w2:5'), 'clean', null, '2026-12-07');
select engine.undo_attempt(pg_temp.uid(), (select id from public.attempts where problem_id = pg_temp.pid('w2:5')));
select is((select status from public.problems where source_key = 'w2:5'), 'todo', 'undo new: back to todo');
select is((select count(*)::int from public.revision_state where problem_id = pg_temp.pid('w2:5')), 0, 'undo new: revision state removed');

-- ---------------------------------------------------------------- Tue 8 Dec: rollover + catch-up
set local cadence.today = '2026-12-08';
create temp table plan_tue as select engine.today_plan(pg_temp.uid(), '2026-12-08') as j;
select is((select status from public.catch_up where problem_id = pg_temp.pid('w1:3')), 'pending', 'unfinished Solve item goes to the catch-up pile');
select isnt((select rolled_over_at from public.days where date = '2026-12-07'), null, 'Mon rolled over by Tuesday''s first call');
select is((select done_count from public.days where date = '2026-12-07'), 6, 'Mon days row: 6 done');
select is((select j ->> 'day_type' from plan_tue), 'normal', 'Tue: normal after a full day');
select is((select j -> 'solve' -> 0 ->> 'title' from plan_tue), 'W1 problem 4', 'Tue: catch-up item is not added to tomorrow');
select is((select (j -> 'catch_up' ->> 'size')::int from plan_tue), 1, 'Tue: catch-up size 1');
select is((select jsonb_array_length(j -> 'catch_up' -> 'items') from plan_tue), 0, 'Tue: no catch-up slots on Tuesday');
select is((select (j ->> 'streak')::int from plan_tue), 1, 'Tue: streak 1 before logging (Mon)');
select engine.log_outcome(pg_temp.uid(), pg_temp.pid('w1:4'), 'clean', 25, '2026-12-08');
select is((select (j ->> 'streak')::int from engine.today_plan(pg_temp.uid(), '2026-12-08') j), 2, 'Tue: streak 2 once today qualifies');

-- ---------------------------------------------------------------- Wed 9 Dec: light (1 item yesterday)
set local cadence.today = '2026-12-09';
create temp table plan_wed as select engine.today_plan(pg_temp.uid(), '2026-12-09') as j;
select is((select j ->> 'day_type' from plan_wed), 'light', 'Wed: 1 item yesterday -> light');
select is((select jsonb_array_length(j -> 'solve') from plan_wed), 0, 'Wed light: no new problems when revisions are due');
select is((select jsonb_array_length(j -> 'revise') from plan_wed), 2, 'Wed light: 2 revisions');
select is((select jsonb_array_length(j -> 'tonight') from plan_wed), 0, 'Wed light: no prep');
select is((select (j -> 'catch_up' ->> 'size')::int from plan_wed), 3, 'Wed: Tue leftovers joined the pile');
-- nothing logged on Wednesday

-- ---------------------------------------------------------------- Thu 10 Dec: comeback
set local cadence.today = '2026-12-10';
create temp table plan_thu as select engine.today_plan(pg_temp.uid(), '2026-12-10') as j;
select is((select j ->> 'day_type' from plan_thu), 'comeback', 'Thu: nothing logged yesterday -> comeback');
select is((select (j ->> 'yesterday_zero')::boolean from plan_thu), true, 'Thu: yesterday was a zero day');
select is((select j ->> 'message' from plan_thu), 'Don''t miss two days in a row.', 'Thu: one plain line');
select is((select j -> 'revise' -> 0 ->> 'title' from plan_thu), 'Mastered one', 'Thu: opens with an easy win');
select is((select (j -> 'revise' -> 0 ->> 'easy_win')::boolean from plan_thu), true, 'Thu: easy win flagged');
select is((select jsonb_array_length(j -> 'revise') from plan_thu), 2, 'Thu: half revision capacity (2)');
select is((select jsonb_array_length(j -> 'solve') from plan_thu), 2, 'Thu: 2 most important new problems');
select is((select j -> 'solve' -> 0 ->> 'title' from plan_thu), 'W1 problem 7', 'Thu: next in plan order (pile excluded)');
select is((select (j ->> 'streak')::int from plan_thu), 0, 'Thu: zero day broke the streak');
select is((select (j ->> 'yesterday_zero')::boolean from plan_tue), false, 'Tue was not after a zero day');
select ok(pg_temp.log_all(pg_temp.uid(), '2026-12-10', array['solve', 'revise']) = 4, 'Thu: log all 4');

-- ---------------------------------------------------------------- Fri 11 Dec: off (set in advance)
set local cadence.today = '2026-12-10';
select engine.set_day_type(pg_temp.uid(), '2026-12-11', 'off');
set local cadence.today = '2026-12-11';
create temp table plan_fri as select engine.today_plan(pg_temp.uid(), '2026-12-11') as j;
select is((select j ->> 'day_type' from plan_fri), 'off', 'Fri: preset off');
select is((select (j ->> 'preset')::boolean from plan_fri), true, 'Fri: marked as set in advance');
select is((select jsonb_array_length(j -> 'solve') + jsonb_array_length(j -> 'revise') from plan_fri), 0, 'Fri off: nothing planned');

-- ---------------------------------------------------------------- Sat 12 Dec: normal after off, catch-up morning
set local cadence.today = '2026-12-12';
create temp table plan_sat as select engine.today_plan(pg_temp.uid(), '2026-12-12') as j;
select is((select j ->> 'day_type' from plan_sat), 'normal', 'Sat: an off day does not trigger comeback');
select is((select (j ->> 'yesterday_zero')::boolean from plan_sat), false, 'Sat: no zero-day line after an off day');
select is((select jsonb_array_length(j -> 'catch_up' -> 'items') from plan_sat), 3, 'Sat: catch-up pile scheduled in the morning');
select is((select j -> 'catch_up' -> 'items' -> 0 ->> 'title' from plan_sat), 'W1 problem 3', 'Sat: oldest catch-up first');
select is((select jsonb_array_length(j -> 'solve') from plan_sat), 4, 'Sat: remaining W1 problems (only 4 left outside the pile)');
select is((select (j ->> 'streak')::int from plan_sat), 1, 'Sat: off day skipped, Thu counts');
select engine.log_outcome(pg_temp.uid(), pg_temp.pid('w1:3'), 'clean', 30, '2026-12-12');
select is((select status from public.catch_up where problem_id = pg_temp.pid('w1:3')), 'done', 'logging a catch-up item clears it');

-- set_day_type on a fixed day rebuilds the unlogged part
select engine.set_day_type(pg_temp.uid(), '2026-12-12', 'light');
select is((select day_type from public.days where date = '2026-12-12'), 'light', 'Sat switched to light');
select ok((select count(*) from public.day_items where date = '2026-12-12' and done_at is not null) = 1, 'logged item kept after switch');
select ok((select count(*) from public.day_items where date = '2026-12-12' and done_at is null and kind in ('solve', 'revise')) <= 2,
          'light day rebuilt small');
select engine.set_day_type(pg_temp.uid(), '2026-12-12', 'normal');
select is((select preset from public.days where date = '2026-12-12'), false, 'cleared preset');

-- ---------------------------------------------------------------- trimming
-- 12 extra pile items: 3 theory, 3 easy in a finished topic, 3 medium dups, 3 hard DP
insert into public.problems (user_id, source_key, step, topic, title, difficulty, status, planned_week, plan_order, is_theory, dup_group)
select pg_temp.uid(), 'trim:' || g, case when g > 9 then 16 else 12 end,
       case when g between 4 and 6 then 'Done Topic' when g > 9 then 'DP - Strings' else 'Greedy - Easy' end,
       'Trim ' || g,
       case when g between 7 and 9 then 'Medium' when g > 9 then 'Hard' when g between 4 and 6 then 'Easy' else 'Medium' end,
       'todo', 2, 2100 + g, g <= 3, case when g between 7 and 9 then 'dupgrp' end
from generate_series(1, 12) g;
insert into public.problems (user_id, source_key, step, topic, title, difficulty, status, dup_group)
values (pg_temp.uid(), 'trim:solved-dup', 12, 'Greedy - Easy', 'Solved dup', 'Medium', 'done', 'dupgrp');
insert into public.problems (user_id, source_key, step, topic, title, difficulty, status)
select pg_temp.uid(), 'done-topic:' || g, 12, 'Done Topic', 'Done topic ' || g, 'Easy', 'done' from generate_series(1, 40) g;
delete from public.catch_up;
insert into public.catch_up (user_id, problem_id, added_on)
select pg_temp.uid(), id, '2026-12-12' from public.problems where source_key like 'trim:%' and source_key <> 'trim:solved-dup';
select is(engine.trim_catch_up(pg_temp.uid(), '2026-12-13'), 4, 'pile of 12 trimmed to 8');
select is((select count(*)::int from public.catch_up where status = 'pending'), 8, '8 left in the pile');
select is((select count(*)::int from public.catch_up c join public.problems p on p.id = c.problem_id
           where c.status = 'trimmed' and p.topic = 'Done Topic'), 3, 'rule 1 first: Easy problems in a >= 90% done topic');
select is((select count(*)::int from public.catch_up c join public.problems p on p.id = c.problem_id
           where c.status = 'trimmed' and p.is_theory), 1, 'then rule 2: theory rows');
select is((select count(*)::int from public.catch_up c join public.problems p on p.id = c.problem_id
           where c.status = 'trimmed' and p.difficulty = 'Hard'), 0, 'never trims Hard DP');
select is((select count(*)::int from public.problems where source_key like 'trim:%' and status = 'skipped'), 4, 'trimmed problems are skipped');
select ok((select bool_and(trim_reason is not null) from public.catch_up where status = 'trimmed'), 'every trim records a reason');
-- push to rule 3
insert into public.catch_up (user_id, problem_id, added_on)
select pg_temp.uid(), id, '2026-12-13' from public.problems where source_key like 'w2:%';
select is(engine.trim_catch_up(pg_temp.uid(), '2026-12-14'), 5, 'second trim: 13 -> 8');
select is((select count(*)::int from public.catch_up c join public.problems p on p.id = c.problem_id
           where c.status = 'trimmed' and p.dup_group = 'dupgrp'), 3, 'rule 3: mediums with a solved near-duplicate');
select is((select count(*)::int from public.catch_up where status = 'pending'), 8, 'pile back at 8');
insert into public.problems (user_id, source_key, step, topic, title, difficulty, status, planned_week, plan_order)
values (pg_temp.uid(), 'hard:extra', 16, 'DP - Strings', 'Hard extra', 'Hard', 'todo', 2, 2200);
insert into public.catch_up (user_id, problem_id, added_on) values (pg_temp.uid(), pg_temp.pid('hard:extra'), '2026-12-13');
select is(engine.trim_catch_up(pg_temp.uid(), '2026-12-14'), 0, 'nothing trimmable left: pile stays at 9');

-- ---------------------------------------------------------------- Sunday and Wednesday capacity
select is((select cap_new from engine.capacity(pg_temp.uid(), '2026-12-13', 'normal')), 0, 'Sunday: no new problems');
select is((select cap_rev from engine.capacity(pg_temp.uid(), '2026-12-13', 'normal')), 6, 'Sunday: revisions');
select is((select cap_new from engine.capacity(pg_temp.uid(), '2026-12-16', 'normal')), 2, 'Wednesday: 2 new');
select is((select timed_set from engine.capacity(pg_temp.uid(), '2026-12-16', 'normal')), true, 'Wednesday: timed set');
select is((select cap_new from engine.capacity(pg_temp.uid(), '2026-12-19', 'normal')), 6, 'Saturday: 6 new');
select is((select cap_catchup from engine.capacity(pg_temp.uid(), '2026-12-18', 'normal')), 3, 'Friday night: catch-up');

-- ---------------------------------------------------------------- weeks + rollover idempotency
set local cadence.today = '2026-12-13';
select engine.today_plan(pg_temp.uid(), '2026-12-13');
select is((select done_new from public.weeks where week_no = 1), 6, 'week 1 done_new after Saturday rollover');
select lives_ok($$select engine.rollover(pg_temp.uid(), '2026-12-12')$$, 'rollover twice is safe');
select is((select done_new from public.weeks where week_no = 1), 6, 'rollover is idempotent');

-- ---------------------------------------------------------------- errors
select throws_ok($$select engine.log_outcome(pg_temp.uid(), pg_temp.pid('w1:1'), 'great', null, '2026-12-13')$$,
                 '22023', 'Unknown outcome great', 'unknown outcome rejected');
select throws_ok($$select engine.set_day_type(pg_temp.uid(), '2026-12-20', 'comeback')$$,
                 '22023', null, 'comeback cannot be set by hand');
select engine.log_outcome(pg_temp.uid(), pg_temp.pid('rev:5'), 'clean', null, '2026-12-13');
select engine.log_outcome(pg_temp.uid(), pg_temp.pid('rev:5'), 'clean', null, '2026-12-13');
select throws_ok(format($$select engine.undo_attempt(%L, %L)$$, pg_temp.uid(),
                        (select id from public.attempts where problem_id = pg_temp.pid('rev:5') order by done_at limit 1)),
                 '22023', 'Only the latest attempt can be undone', 'only the latest attempt can be undone');

select * from finish();
rollback;
