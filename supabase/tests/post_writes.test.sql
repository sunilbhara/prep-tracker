-- Edits and deletes over POST: patch_row, delete_row, patch_job_settings
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

delete from auth.users where lower(email) = (select lower(owner_email) from engine.app_config);
insert into auth.users (id, email, aud, role, instance_id)
values ('00000000-0000-0000-0000-0000000000a1', (select owner_email from engine.app_config), 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
create temp table owner_cfg as select owner_email from engine.app_config;
update engine.app_config set owner_email = 'other@example.com';
insert into auth.users (id, email, aud, role, instance_id)
values ('00000000-0000-0000-0000-0000000000b2', 'other@example.com', 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
update engine.app_config set owner_email = (select owner_email from owner_cfg);

insert into public.problems (id, user_id, source_key, step, topic, title, difficulty, status, planned_week, plan_order)
values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'pw:1', 1, 'Arrays', 'Two Sum', 'Easy', 'todo', 1, 1);
insert into public.job_settings (user_id, min_ctc_lpa) values ('00000000-0000-0000-0000-0000000000a1', 18);
insert into public.applications (id, user_id, company, role)
values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1', 'Acme', 'Engineer'),
       ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000a1', 'Beta', 'Engineer');


-- ---------------------------------------------------------------- as the owner
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

select is(public.patch_row('problems', '00000000-0000-0000-0000-0000000000c1', '{"note": "hash map"}'),
          '00000000-0000-0000-0000-0000000000c1'::uuid, 'a note saves');
select is((select note from public.problems where id = '00000000-0000-0000-0000-0000000000c1'), 'hash map', 'the note is stored');
select lives_ok($$select public.patch_row('problems', '00000000-0000-0000-0000-0000000000c1',
                  '{"gfg_url": "https://www.geeksforgeeks.org/problems/two-sum", "leetcode_url": null}')$$, 'links save');
select is((select gfg_url from public.problems where id = '00000000-0000-0000-0000-0000000000c1'),
          'https://www.geeksforgeeks.org/problems/two-sum', 'the GFG link is stored');
select is((select note from public.problems where id = '00000000-0000-0000-0000-0000000000c1'), 'hash map',
          'columns not in the patch stay as they were');
select throws_ok($$select public.patch_row('problems', '00000000-0000-0000-0000-0000000000c1', '{"title": "x"}')$$,
                 '42501', null, 'a problem title cannot be edited');
select throws_ok($$select public.patch_row('task_runs', '00000000-0000-0000-0000-0000000000c1', '{"status": "ok"}')$$,
                 '42501', null, 'tables outside the list are refused');
select throws_ok($$select public.patch_row('problems', '00000000-0000-0000-0000-0000000000c1', '[]')$$,
                 '22023', null, 'the patch must be an object');
select throws_ok($$select public.patch_row('problems', gen_random_uuid(), '{"note": "x"}')$$,
                 'P0002', null, 'a missing row is reported');
select lives_ok($$select public.patch_row('applications', '00000000-0000-0000-0000-0000000000d1', '{"stage": "Applied"}')$$,
                'an application edit saves');

select lives_ok($$select public.patch_job_settings('{"daily_target": 9, "min_ctc_lpa": 20}')$$, 'settings save');
select is((select daily_target from public.job_settings), 9, 'the daily target is stored');
select throws_ok($$select public.patch_job_settings('{"weights": {"skills": 100}}')$$,
                 '42501', null, 'match weights stay read-only');

select is(public.delete_row('applications', '00000000-0000-0000-0000-0000000000d2'),
          '00000000-0000-0000-0000-0000000000d2'::uuid, 'an application deletes');
select is((select count(*)::int from public.applications), 1, 'one application is left');
select throws_ok($$select public.delete_row('problems', '00000000-0000-0000-0000-0000000000c1')$$,
                 '42501', null, 'problems cannot be deleted');

-- ---------------------------------------------------------------- as another account
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;

select throws_ok($$select public.patch_row('problems', '00000000-0000-0000-0000-0000000000c1', '{"note": "mine"}')$$,
                 'P0002', null, 'another account cannot edit the row');
select throws_ok($$select public.delete_row('applications', '00000000-0000-0000-0000-0000000000d1')$$,
                 'P0002', null, 'another account cannot delete the row');
select throws_ok($$select public.patch_job_settings('{"daily_target": 1}')$$,
                 'P0002', null, 'another account has no settings to change');

-- ---------------------------------------------------------------- anon
reset role;
set local role anon;
select throws_ok($$select public.patch_row('problems', '00000000-0000-0000-0000-0000000000c1', '{"note": "x"}')$$,
                 '42501', null, 'anon cannot call patch_row');

reset role;
select * from finish();
rollback;
