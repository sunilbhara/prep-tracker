-- Email entry point (engine.email_plan) and the comeback easy-win fallback
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

delete from auth.users where lower(email) = (select lower(owner_email) from engine.app_config);

select throws_ok($$select engine.email_plan('2026-12-07')$$, 'P0002', 'Owner account not found', 'no owner: clear error');

insert into auth.users (id, email, aud, role, instance_id)
values ('00000000-0000-0000-0000-0000000000a1', (select owner_email from engine.app_config), 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
\set uid '''00000000-0000-0000-0000-0000000000a1''::uuid'

-- W1: 6 todo problems. Done: one Easy with a far-off revision (seeded like the sheet), one Medium due.
insert into public.problems (user_id, source_key, step, topic, title, difficulty, status, planned_week, plan_order)
select :uid, 'w1:' || g, 3, 'Arrays', 'W1 problem ' || g, 'Medium', 'todo', 1, 1000 + g from generate_series(1, 6) g;
insert into public.problems (user_id, source_key, step, topic, title, difficulty, status)
values (:uid, 'done:easy', 1, 'Basics', 'Old easy one', 'Easy', 'done'),
       (:uid, 'done:med', 4, 'BS', 'Old medium one', 'Medium', 'done');
insert into public.revision_state (problem_id, user_id, interval_step, next_due, confidence)
select id, :uid, 2, date '2027-01-25', null::int from public.problems where source_key = 'done:easy'
union all select id, :uid, 0, '2026-12-05', 1 from public.problems where source_key = 'done:med';
insert into public.weeks (user_id, week_no, start_date, target_new) values (:uid, 1, '2026-12-07', 6);

-- before the plan
select is(engine.email_plan('2026-12-06') ->> 'before_start', 'true', 'before start: small payload');
select is(engine.email_plan('2026-12-06') ->> 'nudge', 'false', 'before start: no nudge');
select is(engine.email_plan('2026-12-06') ->> 'app_url', 'https://cadence-prep.netlify.app', 'before start: app link');

-- Monday morning
select set_config('cadence.today', '2026-12-07', true);
create temp table mon as select engine.email_plan('2026-12-07') j;
select ok((select j ?& array['date','plan_week','day_type','streak','solve','revise','catch_up','tonight','logged','nudge','app_url'] from mon),
          'payload carries the plan, logged counts, nudge and link');
select is((select j ->> 'nudge' from mon), 'true', 'nothing logged yet: nudge');
select is((select j -> 'logged' ->> 'new' from mon), '0', 'logged new 0');
select is((select jsonb_array_length(j -> 'solve') from mon), 3, 'same plan as today_plan: 3 new');
select is(engine.email_plan('2026-12-07'), engine.today_plan(:uid, '2026-12-07')
          || jsonb_build_object('logged', engine.email_plan('2026-12-07') -> 'logged', 'nudge', true,
                                'app_url', 'https://cadence-prep.netlify.app'),
          'email_plan is today_plan plus three keys');

select engine.log_outcome(:uid, id, 'clean', 20, '2026-12-07') from public.problems where source_key = 'w1:1';
select is(engine.email_plan('2026-12-07') ->> 'nudge', 'false', 'one problem logged: no nudge');
select is(engine.email_plan('2026-12-07') -> 'logged' ->> 'new', '1', 'logged new 1');

-- an off day never nudges
select engine.set_day_type(:uid, '2026-12-08', 'off');
select set_config('cadence.today', '2026-12-08', true);
select is(engine.email_plan('2026-12-08') ->> 'nudge', 'false', 'off day: no nudge');

-- Wed after the off day: normal; log nothing -> Thu comeback.
select set_config('cadence.today', '2026-12-09', true);
select is(engine.email_plan('2026-12-09') ->> 'day_type', 'normal', 'Wed after off day: normal');
select set_config('cadence.today', '2026-12-10', true);
create temp table thu as select engine.email_plan('2026-12-10') j;
select is((select j ->> 'day_type' from thu), 'comeback', 'Thu after a zero day: comeback');
-- w1:1 (clean Mon, confidence 3) is due Tue, so it is the easy win even though it is due
select is((select j -> 'revise' -> 0 ->> 'title' from thu), 'W1 problem 1', 'easy win: a due confidence-3 problem counts');
select is((select (j -> 'revise' -> 0 ->> 'easy_win')::boolean from thu), true, 'easy win flagged');
select is((select count(*)::int from thu, jsonb_array_elements(j -> 'revise') x where x ->> 'title' = 'W1 problem 1'), 1,
          'easy win is not listed twice');

-- no confidence-3 or Mastered problem at all: fall back to an Easy problem already solved
delete from public.day_items where date = '2026-12-10';
update public.days set materialized_at = null where date = '2026-12-10';
update public.revision_state set confidence = 2 where confidence = 3;
select is(engine.today_plan(:uid, '2026-12-10') -> 'revise' -> 0 ->> 'title', 'Old easy one', 'fallback: an Easy problem already solved');

-- the entry point is private
set local role authenticated;
select throws_ok($$select engine.email_plan()$$, '42501', null, 'not callable from the API');
reset role;

select * from finish();
rollback;
