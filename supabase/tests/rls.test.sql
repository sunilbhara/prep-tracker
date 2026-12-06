-- Security: RLS, grants, sign-up guard
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Tests own the data: drop any local owner account for this transaction (rolled back at the end).
delete from auth.users where lower(email) = (select lower(owner_email) from engine.app_config);

-- owner + one problem
insert into auth.users (id, email, aud, role, instance_id)
values ('00000000-0000-0000-0000-0000000000a1', (select owner_email from engine.app_config), 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
insert into public.problems (user_id, source_key, step, topic, title, difficulty, planned_week, plan_order)
values ('00000000-0000-0000-0000-0000000000a1', 'x:1', 3, 'Array - Easy', 'Owner problem', 'Easy', 1, 1001);
insert into public.prep_items (user_id, source_key, track, title, planned_week, plan_order)
values ('00000000-0000-0000-0000-0000000000a1', 'prep:1', 'Behavioral', 'Story: hardest bug', 10, 1);

-- a second account, created by briefly pointing the guard at it
update engine.app_config set owner_email = 'intruder@example.com';
insert into auth.users (id, email, aud, role, instance_id)
values ('00000000-0000-0000-0000-0000000000b2', 'intruder@example.com', 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
update engine.app_config set owner_email = (select email from auth.users where id = '00000000-0000-0000-0000-0000000000a1');

select throws_ok($$insert into auth.users (id, email, aud, role, instance_id)
                   values (gen_random_uuid(), 'someone@example.com', 'authenticated', 'authenticated',
                           '00000000-0000-0000-0000-000000000000')$$,
                 '42501', 'Sign-ups are closed', 'sign-ups are restricted to the owner');

select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0, 'RLS on every public table');

-- anon: no table access, no RPC
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$select count(*) from public.problems$$, '42501', null, 'anon cannot read problems');
select throws_ok($$select public.today_plan('2026-12-07')$$, '42501', null, 'anon call to today_plan is refused');
reset role;
select ok(not has_function_privilege('anon', 'public.today_plan(date)', 'execute'), 'anon cannot call today_plan');
select ok(not has_function_privilege('anon', 'public.log_outcome(uuid, text, int, date)', 'execute'), 'anon cannot call log_outcome');
select ok(not has_schema_privilege('authenticated', 'engine', 'usage'), 'engine schema is not reachable by users');
select ok(not has_schema_privilege('anon', 'engine', 'usage'), 'engine schema is not reachable by anon');

-- intruder: sees nothing of the owner's
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';
select is((select count(*)::int from public.problems), 0, 'other user sees no owner rows');
select is((select jsonb_array_length(public.today_plan('2026-12-07') -> 'solve')), 0, 'other user gets an empty plan');
select throws_ok($$select engine.today()$$, '42501', null, 'engine schema is not callable directly');
reset role;

-- owner
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is((select count(*)::int from public.problems), 1, 'owner sees own rows');
select is((select public.today_plan('2026-12-07') -> 'solve' -> 0 ->> 'title'), 'Owner problem', 'owner plan via RPC');
select is((select (public.today_plan('2026-12-05') ->> 'before_start')::boolean), true, 'before 7 Dec: pre-plan payload');
select is((select public.today_plan('2026-12-05') -> 'first_day' -> 0 ->> 'title'), 'Owner problem', 'pre-plan shows the first problems');
select is((select count(*)::int from public.days where date = '2026-12-05'), 0, 'pre-plan day is not fixed');
select lives_ok($$update public.problems set note = 'two pointers' where source_key = 'x:1'$$, 'owner can edit a note');
select throws_ok($$insert into public.attempts (user_id, problem_id, kind, outcome, day)
                   select user_id, id, 'new', 'clean', '2026-12-07' from public.problems$$,
                 '42501', null, 'attempts are written only through the engine');
select is((public.log_outcome((select id from public.problems where source_key = 'x:1'), 'clean', 10, '2026-12-07')) ->> 'kind',
          'new', 'owner logs through RPC');
select is((select count(*)::int from public.attempts), 1, 'owner reads own attempts');
select throws_ok($$insert into public.problems (user_id, source_key, step, topic, title, difficulty)
                   values ('00000000-0000-0000-0000-0000000000b2', 'x:2', 3, 'T', 'Planted', 'Easy')$$,
                 '42501', null, 'cannot write rows for another user');

-- M4: free-text edits only; status goes through the engine
select throws_ok($$update public.problems set status = 'skipped' where source_key = 'x:1'$$,
                 '42501', null, 'problem status is not writable directly');
select throws_ok($$delete from public.problems$$, '42501', null, 'problems cannot be deleted');
select lives_ok($$update public.prep_items set body = '{"situation": "prod outage"}', notes = 'n', confidence = 2$$,
                'owner can edit STAR body, notes and confidence');
select throws_ok($$update public.prep_items set status = 'done'$$, '42501', null, 'prep status is not writable directly');
select lives_ok($$select public.complete_prep((select id from public.prep_items where source_key = 'prep:1'), true, '2026-12-07')$$,
                'prep status changes through the RPC');
select is((select status from public.prep_items where source_key = 'prep:1'), 'done', 'RPC marked the prep item done');
select is((select body ->> 'situation' from public.prep_items where source_key = 'prep:1'), 'prod outage', 'STAR body saved');
select throws_ok($$update public.weeks set notes = 'x'$$, '42501', null, 'weeks are not writable yet (M5)');

select lives_ok($$insert into public.applications (company, role, stage, next_step_on) values ('Acme', 'SDE 2', 'Applied', '2026-12-10')$$,
                'owner adds an application');
select is((select user_id from public.applications where company = 'Acme'), '00000000-0000-0000-0000-0000000000a1'::uuid,
          'application user_id defaults to the signed-in user');
select lives_ok($$update public.applications set stage = 'OA' where company = 'Acme'$$, 'owner moves an application');
select is((select oa_on is not null and entry_type = 'manual' from public.applications where company = 'Acme'), true,
          'OA date stamped by the trigger; entry defaults to manual');
select lives_ok($$insert into public.applications (company, stage, entry_type, match_score) values ('Auto Co', 'Shortlisted', 'automated', 88)$$,
                'owner adds an automated shortlisted job');
select is((select applied_on from public.applications where company = 'Auto Co'), null, 'shortlisted: not applied yet');
select lives_ok($$update public.applications set stage = 'Closed', closed_reason = 'Rejected' where company = 'Auto Co'$$, 'close with a reason');
select is((select applied_on is not null and closed_on is not null from public.applications where company = 'Auto Co'), true,
          'leaving Shortlisted stamps applied_on; closing stamps closed_on');
select throws_ok($$update public.applications set match_score = 120 where company = 'Auto Co'$$, '23514', null, 'match score capped at 100');
select throws_ok($$update public.applications set entry_type = 'bot' where company = 'Auto Co'$$, '23514', null, 'entry type checked');
delete from public.applications where company = 'Auto Co';
select throws_ok($$insert into public.applications (user_id, company) values ('00000000-0000-0000-0000-0000000000b2', 'Planted')$$,
                 '42501', null, 'cannot add an application for another user');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';
select is((select count(*)::int from public.applications), 0, 'other user sees no applications');
with d as (delete from public.applications returning 1)
select is((select count(*)::int from d), 0, 'other user cannot delete the owner''s applications');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select lives_ok($$delete from public.applications where company = 'Acme'$$, 'owner deletes an application');
select is((select count(*)::int from public.applications), 0, 'application gone');
reset role;

-- service role (email script) resolves to the owner
set local role service_role;
set local request.jwt.claims = '{"role": "service_role"}';
select is((select public.today_plan('2026-12-07') ->> 'date'), '2026-12-07', 'service role reads the owner''s plan');
reset role;

select * from finish();
rollback;
