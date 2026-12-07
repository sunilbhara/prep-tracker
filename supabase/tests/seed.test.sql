-- Seed from the CSV exports: counts, idempotency, first plan day
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Tests own the data: drop any local owner account for this transaction (rolled back at the end).
delete from auth.users where lower(email) = (select lower(owner_email) from engine.app_config);

insert into auth.users (id, email, aud, role, instance_id)
values ('00000000-0000-0000-0000-0000000000a1', (select owner_email from engine.app_config), 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
create or replace function pg_temp.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000000a1'::uuid $$;

select is((engine.seed(pg_temp.uid(), '2026-12-05') ->> 'problems')::int, 417, 'seed loads 417 problems');
select is((select count(*)::int from public.problems where status = 'done'), 258, '258 done');
select is((select count(*)::int from public.problems where status = 'skipped'), 3, 'Not Required -> skipped');
select is((select count(*)::int from public.problems where status = 'todo' and planned_week is null), 0, 'every todo problem is planned');
select is((select count(*)::int from public.problems where planned_week = 1), 21, 'W1 has 21 problems');
select is((select count(*)::int from public.prep_items), 67, '67 prep items');
select is((select count(*)::int from public.weeks), 16, '16 weeks');
select is((select count(*)::int from public.checkpoints), 7, '7 checkpoints');
select is((select count(*)::int from public.revision_state), 240, 'revision state for done non-theory problems');
select is((select count(*)::int from public.revision_state where next_due = '2026-12-05'), 11, 'sheet Revision rows due on seed day (theory row excluded)');
select is((select min(next_due) from public.revision_state where next_due > '2026-12-05'), date '2027-01-25',
          'history-less done problems start in Week 8');
select is((select max(next_due) from public.revision_state), date '2027-02-21', 'and finish by Week 11 (no Graph/Trie history yet)');
select is((select count(distinct next_due)::int from public.revision_state r join public.problems p on p.id = r.problem_id
           where p.step between 3 and 5 and r.next_due > '2026-12-05'), 7, 'Week 8 group spread over 7 days');

-- idempotent: second run changes nothing
select is((engine.seed(pg_temp.uid(), '2026-12-05') ->> 'revision_state_added')::int, 0, 'second run adds no revision state');
select is((select count(*)::int from public.problems), 417, 'second run adds no problems');

-- progress survives a re-seed
set local cadence.today = '2026-12-07';
create temp table p as select engine.today_plan(pg_temp.uid(), '2026-12-07') as j;
select is((select j -> 'solve' -> 0 ->> 'title' from p), 'Minimum/Maximum Falling Path Sum (DP-12)',
          'W1 day 1 starts with the next DP problem in sheet order');
select is((select jsonb_array_length(j -> 'revise') from p), 4, 'W1 day 1: 4 overdue sheet revisions');
select engine.log_outcome(pg_temp.uid(), ((select j -> 'solve' -> 0 ->> 'id' from p))::uuid, 'clean', 20, '2026-12-07');
update public.problems set note = 'my note' where source_key = 'a2z:q305';
select engine.seed(pg_temp.uid(), '2026-12-05');
select is((select status from public.problems where source_key = 'a2z:q305'), 'done', 're-seed keeps status');
select is((select note from public.problems where source_key = 'a2z:q305'), 'my note', 're-seed keeps notes');
select is((select leetcode_url from public.problems where source_key = 'a2z:q305'),
          'https://leetcode.com/problems/minimum-falling-path-sum/', 'plan links applied');
select is((select gfg_url from public.problems where source_key = 'a2z:q29'),
          'https://www.geeksforgeeks.org/problems/pascal-triangle0652/1', 'sheet links applied');

select * from finish();
rollback;
