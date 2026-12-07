-- Study order (DP, Graphs, Tries, Heaps, Greedy, rest) and the daily Hard limit
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

delete from auth.users where lower(email) = (select lower(owner_email) from engine.app_config);
insert into auth.users (id, email, aud, role, instance_id)
values ('00000000-0000-0000-0000-0000000000a1', (select owner_email from engine.app_config), 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
\set uid '''00000000-0000-0000-0000-0000000000a1''::uuid'

-- W1 holds leftovers and heaps, W2 holds graphs then DP, W3 greedy and tries: 4 problems a week
insert into public.problems (user_id, source_key, step, topic, title, difficulty, status, planned_week, plan_order) values
  (:uid, 'a1', 3, 'Array - Hard', 'Reverse Pairs', 'Hard', 'todo', 1, 1001),
  (:uid, 'h1', 11, 'Heap - Medium', 'Kth largest', 'Medium', 'todo', 1, 1002),
  (:uid, 'a2', 3, 'Array - Hard', 'Count Inversions', 'Hard', 'done', 1, 1003),
  (:uid, 'h2', 11, 'Heap - Hard', 'Median stream', 'Hard', 'todo', 1, 1004),
  (:uid, 'g1', 15, 'Graph - Learning', 'BFS', 'Easy', 'todo', 2, 2001),
  (:uid, 'g2', 15, 'Graph - BFS/DFS', 'Provinces', 'Medium', 'todo', 2, 2002),
  (:uid, 'd1', 16, 'DP - Subsequences', 'Subset sum', 'Medium', 'todo', 2, 2003),
  (:uid, 'd2', 16, 'DP - Subsequences', 'Partition equal', 'Medium', 'todo', 2, 2004),
  (:uid, 'r1', 12, 'Greedy - Easy', 'Assign cookies', 'Easy', 'todo', 3, 3001),
  (:uid, 't1', 17, 'Tries', 'Implement trie', 'Medium', 'todo', 3, 3002),
  (:uid, 'b1', 13, 'BT - Hard', 'Morris', 'Medium', 'todo', 3, 3003),
  (:uid, 'd3', 16, 'DP - Strings', 'LCS', 'Medium', 'todo', 3, 3004);
insert into public.weeks (user_id, week_no, start_date, target_new) values
  (:uid, 1, '2026-12-07', 4), (:uid, 2, '2026-12-14', 4), (:uid, 3, '2026-12-21', 4);

select is(engine.topic_rank('DP - Strings'), 1, 'DP comes first');
select is(engine.topic_rank('Graph - Topo Sort'), 2, 'then graphs');
select is(engine.topic_rank('Tries'), 3, 'then tries');
select is(engine.topic_rank('Heap - Hard'), 4, 'then heaps');
select is(engine.topic_rank('Greedy - Medium/Hard'), 5, 'then greedy');
select is(engine.topic_rank('Array - Hard'), 6, 'everything else last');

select ok(engine.reorder_plan(:uid) > 0, 'the plan is re-ordered');
select results_eq(
  $$select source_key from public.problems where status = 'todo' order by planned_week, plan_order$$,
  array['d1', 'd2', 'd3', 'g1', 'g2', 't1', 'h1', 'h2', 'r1', 'a1', 'b1'],
  'todo problems follow DP, Graphs, Tries, Heaps, Greedy, rest; sheet order kept inside a topic');
select results_eq(
  $$select planned_week, count(*)::int from public.problems where status = 'todo' group by 1 order by 1$$,
  $$values (1, 3), (2, 4), (3, 4)$$,
  'each week keeps its number of todo problems');
select is((select planned_week from public.problems where source_key = 'a2'), 1, 'a solved problem keeps its week');
select is((select target_new from public.weeks where week_no = 1), 4, 'weekly targets count every planned problem');
select is(engine.reorder_plan(:uid), 0, 'running it again changes nothing');

-- ---------------------------------------------------------------- Hard limit
-- Due revisions: 5 Hard and 3 Medium, all due before Monday 7 Dec.
insert into public.problems (user_id, source_key, step, topic, title, difficulty, status)
select :uid, 'rh' || g, 3, 'Array - Medium', 'Hard rev ' || g, 'Hard', 'done' from generate_series(1, 5) g
union all
select :uid, 'rm' || g, 3, 'Array - Medium', 'Medium rev ' || g, 'Medium', 'done' from generate_series(1, 3) g;
insert into public.revision_state (problem_id, user_id, interval_step, next_due, confidence)
select id, :uid, 0, case when source_key like 'rh%' then date '2026-12-01' else date '2026-12-03' end, 1
from public.problems where source_key like 'r_%' and status = 'done' and source_key ~ '^r[hm][0-9]$';

select set_config('cadence.today', '2026-12-07', true);
select engine.materialize(:uid, '2026-12-07');

select is((select count(*)::int from public.day_items i join public.problems p on p.id = i.problem_id
           where i.date = '2026-12-07' and i.kind = 'revise' and p.difficulty = 'Hard'), 2,
          'at most 2 Hard revisions a day, even when older Hard ones are due');
select is((select count(*)::int from public.day_items where date = '2026-12-07' and kind = 'revise'), 4,
          'the other revision slots go to Medium ones');
select ok((select count(*) from public.day_items i join public.problems p on p.id = i.problem_id
           where i.date = '2026-12-07' and p.difficulty = 'Hard') <= 3, 'at most 3 Hard problems in the day');
select is((select count(*)::int from public.revision_state r join public.problems p on p.id = r.problem_id
           where p.difficulty = 'Hard' and r.next_due <= '2026-12-07'
             and not exists (select 1 from public.day_items i where i.problem_id = r.problem_id)), 3,
          'the other Hard revisions stay due for the next days');

-- A day whose new problems are Hard still gets one Hard revision, so the queue drains.
update public.problems set difficulty = 'Hard' where source_key in ('d1', 'd2', 'd3');
select set_config('cadence.today', '2026-12-08', true);
select engine.materialize(:uid, '2026-12-08');
select is((select count(*)::int from public.day_items i join public.problems p on p.id = i.problem_id
           where i.date = '2026-12-08' and i.kind = 'revise' and p.difficulty = 'Hard'), 1,
          'a Hard-heavy day still drains one Hard revision');

select * from finish();
rollback;
