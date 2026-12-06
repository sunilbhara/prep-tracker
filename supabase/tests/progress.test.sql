-- M5: progress(), Sunday review, re-plan
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

delete from auth.users where lower(email) = (select lower(owner_email) from engine.app_config);

create or replace function pg_temp.setup() returns uuid language plpgsql as $$
declare uid uuid := '00000000-0000-0000-0000-0000000000a1';
begin
  insert into auth.users (id, email, aud, role, instance_id)
  values (uid, (select owner_email from engine.app_config), 'authenticated', 'authenticated',
          '00000000-0000-0000-0000-000000000000');
  -- W1: 12 todo, W2: 5 todo, W4: 3 Tries + 2 String Hard (Tries first in plan order)
  insert into public.problems (user_id, source_key, step, topic, title, difficulty, planned_week, plan_order)
  select uid, 'w1:' || g, 3, 'Array - Medium', 'W1 problem ' || g, 'Medium', 1, 1000 + g from generate_series(1, 12) g;
  insert into public.problems (user_id, source_key, step, topic, title, difficulty, planned_week, plan_order)
  select uid, 'w2:' || g, 11, 'Heap - Medium', 'W2 problem ' || g, 'Medium', 2, 2000 + g from generate_series(1, 5) g;
  insert into public.problems (user_id, source_key, step, topic, title, difficulty, planned_week, plan_order)
  select uid, 'w4t:' || g, 17, 'Tries', 'Trie ' || g, 'Medium', 4, 4000 + g from generate_series(1, 3) g;
  insert into public.problems (user_id, source_key, step, topic, title, difficulty, planned_week, plan_order)
  select uid, 'w4s:' || g, 18, 'String Hard', 'KMP ' || g, 'Hard', 4, 4100 + g from generate_series(1, 2) g;
  -- done before the plan, one skipped
  insert into public.problems (user_id, source_key, step, topic, title, difficulty, status)
  values (uid, 'old:1', 3, 'Array - Medium', 'Old one', 'Easy', 'done'),
         (uid, 'old:2', 3, 'Array - Medium', 'Skipped one', 'Easy', 'skipped');
  insert into public.revision_state (problem_id, user_id, interval_step, next_due, confidence)
  select id, uid, 1, '2026-12-08', 2 from public.problems where source_key = 'old:1';
  insert into public.weeks (user_id, week_no, start_date, target_new, checkpoint_date)
  values (uid, 1, '2026-12-07', 12, null), (uid, 2, '2026-12-14', 5, null),
         (uid, 3, '2026-12-21', 4, null), (uid, 4, '2026-12-28', 5, '2027-01-03');
  insert into public.checkpoints (user_id, source_key, due_on, original_due_on, title)
  values (uid, 'cp1', '2027-01-03', '2027-01-03', 'Heaps, Greedy and backlog done'),
         (uid, 'cp2', '2027-01-24', '2027-01-24', 'DP and Graphs done');
  return uid;
end $$;

select pg_temp.setup();

-- ---------------------------------------------------------------- review week
select is(engine.review_week('2026-12-05'), null, 'no review before the plan');
select is(engine.review_week('2026-12-10'), null, 'no review during W1');
select is(engine.review_week('2026-12-13'), 1, 'Sunday of W1 reviews W1');
select is(engine.review_week('2026-12-15'), 1, 'Tuesday of W2 still reviews W1');
select is(engine.review_week('2026-12-20'), 2, 'Sunday of W2 reviews W2');

-- ---------------------------------------------------------------- progress
select is((engine.progress('00000000-0000-0000-0000-0000000000a1', '2026-12-08') -> 'totals' ->> 'done')::int, 1, 'done count');
select is((engine.progress('00000000-0000-0000-0000-0000000000a1', '2026-12-08') -> 'totals' ->> 'todo')::int, 22, 'todo count');
select is((select t ->> 'total' from jsonb_array_elements(engine.progress('00000000-0000-0000-0000-0000000000a1', '2026-12-08') -> 'topics') t
           where t ->> 'topic' = 'Array - Medium')::int, 13, 'topic total excludes skipped');
select is(jsonb_array_length(engine.progress('00000000-0000-0000-0000-0000000000a1', '2026-12-08') -> 'weeks'), 4, 'all weeks listed');

select engine.log_outcome('00000000-0000-0000-0000-0000000000a1', id, 'clean', null, '2026-12-08')
from public.problems where source_key in ('w1:1', 'w1:2');
select engine.log_outcome('00000000-0000-0000-0000-0000000000a1', (select id from public.problems where source_key = 'old:1'),
                          'clean', null, '2026-12-09');
select is((engine.progress('00000000-0000-0000-0000-0000000000a1', '2026-12-09') -> 'weeks' -> 0 ->> 'done_new')::int, 2,
          'week done_new counts new attempts live');
select is((engine.progress('00000000-0000-0000-0000-0000000000a1', '2026-12-09') -> 'weeks' -> 0 ->> 'revisions')::int, 1,
          'week revisions count live');
select is((engine.progress('00000000-0000-0000-0000-0000000000a1', '2026-12-09') -> 'checkpoints' -> 0 ->> 'days_left')::int, 25,
          'checkpoint days left');

-- ---------------------------------------------------------------- behind -> move checkpoint
-- W1 backlog is 10 todo vs target 12: not behind
select is(engine.replan_suggestion('00000000-0000-0000-0000-0000000000a1', 1), null, 'backlog within one week''s target: no suggestion');
update public.weeks set target_new = 6 where week_no = 1;
select is(engine.replan_suggestion('00000000-0000-0000-0000-0000000000a1', 1) ->> 'kind', 'move_checkpoint', 'behind: move checkpoint');
select is(engine.progress('00000000-0000-0000-0000-0000000000a1', '2026-12-13') -> 'replan' ->> 'to', '2027-01-10',
          'progress carries the suggestion for the review week');
select is((engine.accept_replan('00000000-0000-0000-0000-0000000000a1', 1)) ->> 'checkpoint', 'Heaps, Greedy and backlog done', 'accept returns what changed');
select is((select due_on from public.checkpoints where source_key = 'cp1'), '2027-01-10'::date, 'checkpoint moved a week');
select is((select original_due_on from public.checkpoints where source_key = 'cp1'), '2027-01-03'::date, 'original date kept');
select is((select checkpoint_date from public.weeks where week_no = 4), '2027-01-10'::date, 'week checkpoint date follows');
select ok((select replan is not null from public.weeks where week_no = 1), 'accepted re-plan recorded on the week');
select is(engine.replan_suggestion('00000000-0000-0000-0000-0000000000a1', 1), null, 'no second suggestion for the same week');
select throws_ok($$select engine.accept_replan('00000000-0000-0000-0000-0000000000a1', 1)$$, '22023', null, 'cannot accept twice');

-- ---------------------------------------------------------------- ahead -> pull forward
update public.problems set status = 'done' where planned_week in (1, 2);
select is(engine.replan_suggestion('00000000-0000-0000-0000-0000000000a1', 2) ->> 'topic', 'Tries', 'ahead: first topic of the week after next');
select is((engine.replan_suggestion('00000000-0000-0000-0000-0000000000a1', 2) ->> 'count')::int, 3, 'counts that topic''s todo problems');
select lives_ok($$select engine.accept_replan('00000000-0000-0000-0000-0000000000a1', 2)$$, 'accept pull forward');
select is((select count(*)::int from public.problems where topic = 'Tries' and planned_week = 3), 3, 'Tries moved into W3');
select is((select count(*)::int from public.problems where topic = 'String Hard' and planned_week = 4), 2, 'other W4 topics stay');

-- ---------------------------------------------------------------- Sunday review
select throws_ok($$select engine.save_review('00000000-0000-0000-0000-0000000000a1', 2, null, null, null, '2026-12-13')$$,
                 '22023', null, 'cannot review a future week');
select throws_ok($$select engine.save_review('00000000-0000-0000-0000-0000000000a1', 1, 0, null, null, '2026-12-13')$$,
                 '22023', null, 'rank must be positive');
select lives_ok($$select engine.save_review('00000000-0000-0000-0000-0000000000a1', 1, 4321, 11.5, '  Slow on DP  ', '2026-12-13')$$,
                'save review');
select is((select contest_rank from public.weeks where week_no = 1), 4321, 'rank saved');
select is((select notes from public.weeks where week_no = 1), 'Slow on DP', 'notes trimmed');
select ok((select reviewed_at is not null from public.weeks where week_no = 1), 'reviewed_at set');
select engine.rollover('00000000-0000-0000-0000-0000000000a1', '2026-12-13');
select is((select hours from public.weeks where week_no = 1), 11.5, 'nightly rollover keeps reviewed hours');

-- ---------------------------------------------------------------- access
select ok(not has_function_privilege('anon', 'public.progress(date)', 'execute'), 'anon cannot read progress');
select ok(not has_function_privilege('anon', 'public.save_review(int, int, numeric, text, date)', 'execute'), 'anon cannot save a review');
select ok(has_function_privilege('authenticated', 'public.accept_replan(int)', 'execute'), 'signed-in user can accept a re-plan');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is((public.progress('2026-12-13') ->> 'review_week')::int, 1, 'owner reads progress via RPC');
select lives_ok($$select public.save_review(1, 4000, 12, 'edited', '2026-12-14')$$, 'owner saves review via RPC');
reset role;

select * from finish();
rollback;
