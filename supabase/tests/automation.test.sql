-- Run log, weekly coach suggestions, job settings, companies and resumes
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

delete from auth.users where lower(email) = (select lower(owner_email) from engine.app_config);
insert into auth.users (id, email, aud, role, instance_id)
values ('00000000-0000-0000-0000-0000000000a1', (select owner_email from engine.app_config), 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
-- a second account, created by briefly pointing the sign-up guard at it
create temp table owner_cfg as select owner_email from engine.app_config;
update engine.app_config set owner_email = 'other@example.com';
insert into auth.users (id, email, aud, role, instance_id)
values ('00000000-0000-0000-0000-0000000000b2', 'other@example.com', 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
update engine.app_config set owner_email = (select owner_email from owner_cfg);
\set uid '''00000000-0000-0000-0000-0000000000a1''::uuid'

-- one problem with history, so the nightly job has a user to close
insert into public.problems (user_id, source_key, step, topic, title, difficulty, status, planned_week, plan_order)
select :uid, 'rec:' || g, 7, 'Hard Recursion', 'Rec ' || g, 'Hard', 'todo', 1, g from generate_series(1, 4) g;
insert into public.job_settings (user_id, min_ctc_lpa) values (:uid, 18);
select set_config('cadence.today', '2026-12-13', true);

-- ---------------------------------------------------------------- run log
select ok(engine.log_run('morning_email', 'sent', 'W1 D7: 0 new, 6 revisions') > 0, 'a task logs a run');
select is((select run_date from public.task_runs where task = 'morning_email'), '2026-12-13'::date, 'run date is today (IST)');
select throws_ok($$select engine.log_run('morning_email', 'maybe')$$, '23514', null, 'status is checked');
select throws_ok($$select engine.log_run('coffee', 'ok')$$, '23514', null, 'task name is checked');

select engine.rollover_all();
select is((select status || ' ' || run_date from public.task_runs where task = 'nightly_close'), 'ok 2026-12-12',
          'the nightly job logs itself for the day it closed');

-- ---------------------------------------------------------------- coach
-- 4 attempts on Hard Recursion, 3 not clean
select engine.log_outcome(:uid, id, case when source_key = 'rec:1' then 'clean' else 'struggled' end, 30, '2026-12-10')
from public.problems where source_key like 'rec:%';
create temp table ins as select engine.weekly_insights('2026-12-13') j;
select is((select j -> 'weak_topics' -> 0 ->> 'topic' from ins), 'Hard Recursion', 'weak topic found from the last 14 days');
select is((select (j -> 'weak_topics' -> 0 ->> 'misses')::int from ins), 3, 'misses counted');
select is((select jsonb_array_length(j -> 'weak_topics' -> 0 -> 'weak_problem_ids') from ins), 3,
          'weak problems are those below confidence 3');

create temp table sg as
select engine.add_suggestion('revision_boost', 'Extra revision: Hard Recursion', '3 of 4 struggled',
  jsonb_build_object('topic', 'Hard Recursion', 'problem_ids', (select j -> 'weak_topics' -> 0 -> 'weak_problem_ids' from ins))) id;
select is(engine.add_suggestion('revision_boost', 'Extra revision: Hard Recursion', 'again', '{}'), (select id from sg),
          're-running the coach does not duplicate a suggestion');
select throws_ok($$select engine.add_suggestion('match_weights', 'New weights', null, '{"weights": {"skills": 50}}')$$,
                 '22023', 'Weights must add up to 100', 'weights must add up to 100');

-- accepting only pulls revisions forward: push these out first
update public.revision_state set next_due = '2026-12-20';
-- accept as the owner
grant select on sg to authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select is((select public.decide_suggestion((select id from sg), true) ->> 'moved'), '3', 'accepting moves 3 revisions');
select is((select count(*)::int from public.revision_state where next_due = '2026-12-14'), 3, 'they are due tomorrow');
select throws_ok($$select public.decide_suggestion((select id from sg), false)$$, '22023', 'Already decided', 'decided once');
select throws_ok($$update public.suggestions set status = 'accepted'$$, '42501', null, 'suggestions are not writable directly');
select throws_ok($$update public.job_settings set weights = '{}'$$, '42501', null, 'weights change only through a suggestion');
select lives_ok($$update public.job_settings set scan_from = '2026-12-14', daily_target = 6$$, 'scan settings are editable');
select is((select jsonb_array_length(public.automation(14) -> 'runs')), 2, 'automation shows the runs');
select is((select public.automation(14) ->> 'scan_from'), '2026-12-14', 'and the scan start');
select throws_ok($$select engine.log_run('nudge', 'ok')$$, '42501', null, 'the app cannot write the run log');
reset role;

select engine.add_suggestion('match_weights', 'Referrals convert: weight company fit higher', null,
  '{"weights": {"skills": 30, "stack": 15, "seniority": 15, "domain": 10, "location": 10, "company": 15, "freshness": 5}}');
select engine.decide_suggestion(:uid, (select id from public.suggestions where kind = 'match_weights'), true, '2026-12-13');
select is((select (weights ->> 'company')::int from public.job_settings where user_id = :uid), 15, 'accepted weights apply');

-- ---------------------------------------------------------------- companies, resumes, isolation
insert into public.companies (user_id, name, category) values (:uid, 'Adobe', 'Tier 1');
insert into public.applications (user_id, company, stage) values (:uid, 'adobe ', 'Applied');
select is((select c.name from public.applications a join public.companies c on c.id = a.company_id), 'Adobe',
          'an application links itself to the company by name');
insert into public.resumes (user_id, name, kind) values (:uid, 'master', 'master');
select throws_ok($$insert into public.resumes (user_id, name) values ('00000000-0000-0000-0000-0000000000a1', 'master')$$,
                 '23505', null, 'resume names are unique');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.companies) + (select count(*)::int from public.resumes)
          + (select count(*)::int from public.task_runs) + (select count(*)::int from public.suggestions), 0,
          'another user sees none of it');
reset role;

select * from finish();
rollback;
