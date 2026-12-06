-- M6: simulate the first plan week (Mon 7 - Sun 13 Dec) on a copy of the real data.
-- Runs in one transaction and rolls back, so the database is unchanged afterwards.
--   npm run simulate        (local stack; local data is a checksum-verified copy of hosted)
--
-- Days:  Mon normal (log everything)       Tue normal (log one problem)
--        Wed light  (from Tue; log nothing: zero day)
--        Thu comeback (easy win first, "Don't miss two days in a row.")
--        Fri normal + catch-up             Sat 6 new + catch-up
--        Sun 0 new, revisions, Sunday review + re-plan
-- Each morning reads engine.email_plan (what the 5:42 AM email sends); each evening reads it
-- again (what the 9:30 PM nudge sees). Checks fail loudly; a report prints at the end.

\set ON_ERROR_STOP on
\o /dev/null
begin;

create temp table sim (
  day date primary key, label text, mode text,
  morning jsonb, evening jsonb, logged int, prep_done int, nudge_morning boolean
);
create temp table checks (n serial, day date, what text, ok boolean, got text);

create function pg_temp.check(d date, what text, ok boolean, got text) returns void
language sql as $$ insert into checks (day, what, ok, got) values (d, what, coalesce(ok, false), got) $$;

/** Log the day's items. mode: all | one | none. Outcomes: mostly clean, some struggled/failed. */
create function pg_temp.play(d date, mode text) returns int
language plpgsql as $$
declare
  uid uuid := engine.owner_uid();
  i record;
  k int := 0;
  oc text;
begin
  if mode = 'none' then return 0; end if;
  for i in
    select di.kind, di.problem_id, di.prep_item_id
    from public.day_items di
    where di.user_id = uid and di.date = d and di.done_at is null
    order by case di.kind when 'revise' then 1 when 'solve' then 2 when 'catchup' then 3 else 4 end, di.position
  loop
    if i.problem_id is not null then
      if mode = 'one' and k >= 1 then continue; end if;
      if mode = 'one' and i.kind <> 'solve' then continue; end if;
      k := k + 1;
      oc := case when k % 7 = 0 then 'failed' when k % 4 = 0 then 'struggled' else 'clean' end;
      perform engine.log_outcome(uid, i.problem_id, oc, 25, d);
    elsif mode = 'all' then
      perform engine.complete_prep(uid, i.prep_item_id, true, d);
    end if;
  end loop;
  return k;
end $$;

create function pg_temp.run(d date, label text, mode text) returns void
language plpgsql as $$
declare m jsonb; e jsonb; n int;
begin
  perform set_config('cadence.today', d::text, true);
  m := engine.email_plan(d);
  n := pg_temp.play(d, mode);
  e := engine.email_plan(d);
  insert into sim values (d, label, mode, m, e, n,
    (select count(*) from public.prep_items p where p.user_id = engine.owner_uid() and p.done_on = d),
    (m ->> 'nudge')::boolean);
end $$;

-- the copy must be untouched before the week starts
select pg_temp.check('2026-12-06', 'starts clean: no attempts, no catch-up, no day plans',
  (select count(*) from public.attempts) + (select count(*) from public.catch_up) + (select count(*) from public.day_items) = 0,
  null);
select pg_temp.check('2026-12-06', 'Sunday before: before_start payload',
  (engine.email_plan('2026-12-06') ->> 'before_start')::boolean and (engine.email_plan('2026-12-06') ->> 'days_to_start') = '1',
  engine.email_plan('2026-12-06') ->> 'days_to_start');

select pg_temp.run('2026-12-07', 'Mon', 'all');
select pg_temp.run('2026-12-08', 'Tue', 'one');
select pg_temp.run('2026-12-09', 'Wed', 'none');
select pg_temp.run('2026-12-10', 'Thu', 'all');
select pg_temp.run('2026-12-11', 'Fri', 'all');
select pg_temp.run('2026-12-12', 'Sat', 'all');
select pg_temp.run('2026-12-13', 'Sun', 'all');

-- Sunday review of W1 (the app's two-minute form)
select set_config('cadence.today', '2026-12-13', true);
select engine.save_review(engine.owner_uid(), 1, 4200, 14, 'Simulated week', '2026-12-13');

-- ------------------------------------------------------------------ checks

-- every day: the email payload is complete and readable without the app
select pg_temp.check(day, 'payload has every key the email reads',
  morning ?& array['date','plan_week','plan_day','day_type','streak','message','capacity','week','solve','revise',
                   'catch_up','tonight','trimmed','checkpoint','logged','nudge','app_url'],
  (select string_agg(k, ',') from jsonb_object_keys(morning) k))
from sim;
select pg_temp.check(day, 'morning nudge false only once something is logged',
  (morning ->> 'nudge')::boolean = ((morning -> 'logged' ->> 'new')::int + (morning -> 'logged' ->> 'revisions')::int = 0
                                    and morning ->> 'day_type' <> 'off'), morning ->> 'nudge')
from sim;
select pg_temp.check(day, '9:30 PM nudge only on the zero day',
  (evening ->> 'nudge')::boolean = (mode = 'none'), evening ->> 'nudge')
from sim;
select pg_temp.check(day, 'plan week 1, day ' || (day - date '2026-12-06'),
  (morning ->> 'plan_week')::int = 1 and (morning ->> 'plan_day')::int = day - date '2026-12-06',
  (morning ->> 'plan_week') || '/' || (morning ->> 'plan_day'))
from sim;
select pg_temp.check(day, 'solve list never exceeds capacity',
  jsonb_array_length(morning -> 'solve') <= (morning -> 'capacity' ->> 'new')::int,
  jsonb_array_length(morning -> 'solve') || ' of ' || (morning -> 'capacity' ->> 'new'))
from sim;
select pg_temp.check(day, 'revise list never exceeds capacity (plus easy win)',
  jsonb_array_length(morning -> 'revise') <= (morning -> 'capacity' ->> 'revise')::int
    + 3 * greatest((morning -> 'capacity' ->> 'new')::int - jsonb_array_length(morning -> 'solve'), 0),
  jsonb_array_length(morning -> 'revise') || ' of ' || (morning -> 'capacity' ->> 'revise'))
from sim;
select pg_temp.check(day, 'revisions oldest first',
  (select bool_and(a.v <= b.v) from
     (select row_number() over (order by t.o) o, (t.x ->> 'next_due')::date v
      from jsonb_array_elements(morning -> 'revise') with ordinality t(x, o)
      where not coalesce((t.x ->> 'easy_win')::boolean, false)) a
     join (select row_number() over (order by t.o) o, (t.x ->> 'next_due')::date v
      from jsonb_array_elements(morning -> 'revise') with ordinality t(x, o)
      where not coalesce((t.x ->> 'easy_win')::boolean, false)) b on b.o = a.o + 1) is not false,
  null)
from sim;
select pg_temp.check(day, 'catch-up never added to tomorrow''s Solve',
  not exists (select 1 from jsonb_array_elements(morning -> 'solve') x
              join public.catch_up c on c.problem_id = (x ->> 'id')::uuid and c.added_on < day),
  null)
from sim;

-- day by day
select pg_temp.check(day, 'Mon normal: 3 new + up to 4 revisions, OOP in C# tonight',
  morning ->> 'day_type' = 'normal' and jsonb_array_length(morning -> 'solve') = 3
  and morning -> 'solve' -> 0 ->> 'title' ilike 'Rearrange%'
  and jsonb_array_length(morning -> 'tonight') >= 1 and morning ->> 'message' is null,
  morning ->> 'day_type' || ' solve=' || jsonb_array_length(morning -> 'solve') || ' tonight=' || jsonb_array_length(morning -> 'tonight'))
from sim where label = 'Mon';
select pg_temp.check(day, 'Mon streak 1 after logging', (evening ->> 'streak')::int = 1, evening ->> 'streak') from sim where label = 'Mon';

select pg_temp.check(day, 'Tue normal: next 3 new in plan order',
  morning ->> 'day_type' = 'normal' and jsonb_array_length(morning -> 'solve') = 3
  and morning -> 'solve' -> 0 ->> 'title' = 'Matrix Median', morning -> 'solve' -> 0 ->> 'title')
from sim where label = 'Tue';
select pg_temp.check(day, 'Tue streak 2 (one new problem keeps it)', (evening ->> 'streak')::int = 2, evening ->> 'streak') from sim where label = 'Tue';

select pg_temp.check(day, 'Wed light (1 item Tue): 2 revisions or 1 new, no timed set, no prep',
  morning ->> 'day_type' = 'light' and not (morning ->> 'timed_set')::boolean
  and jsonb_array_length(morning -> 'solve') + jsonb_array_length(morning -> 'revise') between 1 and 2
  and jsonb_array_length(morning -> 'tonight') = 0,
  morning ->> 'day_type' || ' solve=' || jsonb_array_length(morning -> 'solve') || ' revise=' || jsonb_array_length(morning -> 'revise'))
from sim where label = 'Wed';
select pg_temp.check(day, 'Wed: Tue''s 2 unsolved problems in the catch-up pile',
  (morning -> 'catch_up' ->> 'size')::int = 2 and jsonb_array_length(morning -> 'catch_up' -> 'items') = 0,
  morning -> 'catch_up' ->> 'size')
from sim where label = 'Wed';

select pg_temp.check(day, 'Thu comeback after zero day: message + easy win first + 2 new',
  morning ->> 'day_type' = 'comeback' and (morning ->> 'yesterday_zero')::boolean
  and morning ->> 'message' = 'Don''t miss two days in a row.'
  and (morning -> 'revise' -> 0 ->> 'easy_win')::boolean
  and (coalesce((morning -> 'revise' -> 0 ->> 'interval_step')::int, 0) = 4 or (morning -> 'revise' -> 0 ->> 'confidence')::int = 3)
  and jsonb_array_length(morning -> 'solve') = 2 and jsonb_array_length(morning -> 'tonight') <= 1,
  morning ->> 'day_type' || ' msg=' || coalesce(morning ->> 'message', '-') || ' first=' || coalesce(morning -> 'revise' -> 0 ->> 'title', '-'))
from sim where label = 'Thu';
select pg_temp.check(day, 'Thu streak restarts at 1 (zero day broke it)', (evening ->> 'streak')::int = 1, evening ->> 'streak') from sim where label = 'Thu';
select pg_temp.check(day, 'Only Thu carries the zero-day message',
  (morning ->> 'message' is not null) = (label = 'Thu'), coalesce(morning ->> 'message', '-'))
from sim;

select pg_temp.check(day, 'Fri normal: 3 new + catch-up from the pile (Friday night)',
  morning ->> 'day_type' = 'normal' and jsonb_array_length(morning -> 'solve') = 3
  and jsonb_array_length(morning -> 'catch_up' -> 'items') between 1 and 3,
  'catch_up items=' || jsonb_array_length(morning -> 'catch_up' -> 'items') || ' pile=' || (morning -> 'catch_up' ->> 'size'))
from sim where label = 'Fri';
select pg_temp.check(day, 'Fri: pile empty after logging', (evening -> 'catch_up' ->> 'size')::int = 0, evening -> 'catch_up' ->> 'size') from sim where label = 'Fri';

select pg_temp.check(day, 'Sat: 6 new', morning ->> 'day_type' = 'normal' and jsonb_array_length(morning -> 'solve') = 6,
  jsonb_array_length(morning -> 'solve')::text)
from sim where label = 'Sat';

select pg_temp.check(day, 'Sun: 0 new, revisions only, no prep',
  jsonb_array_length(morning -> 'solve') = 0 and (morning -> 'capacity' ->> 'new')::int = 0
  and jsonb_array_length(morning -> 'revise') between 1 and 6 + 0 and jsonb_array_length(morning -> 'tonight') = 0,
  'revise=' || jsonb_array_length(morning -> 'revise'))
from sim where label = 'Sun';
select pg_temp.check(day, 'Sun streak 4 (Thu-Sun)', (evening ->> 'streak')::int = 4, evening ->> 'streak') from sim where label = 'Sun';

-- week totals and the Sunday review
select pg_temp.check('2026-12-13', 'week done_new matches attempts',
  (select (evening -> 'week' ->> 'done_new')::int from sim where label = 'Sun')
    = (select count(*) from public.attempts where kind = 'new'),
  (select evening -> 'week' ->> 'done_new' from sim where label = 'Sun'));
select pg_temp.check('2026-12-13', 'Sunday review saved and kept by Monday''s rollover',
  (select contest_rank = 4200 and hours = 14 and reviewed_at is not null from public.weeks where week_no = 1), null);
select set_config('cadence.today', '2026-12-14', true);
select engine.today_plan(engine.owner_uid(), '2026-12-14') is not null;
select pg_temp.check('2026-12-14', 'Mon rollover keeps reviewed hours',
  (select hours = 14 from public.weeks where week_no = 1),
  (select hours::text from public.weeks where week_no = 1));
select pg_temp.check('2026-12-13', 'Progress: review week 1 on Sunday',
  (engine.progress(engine.owner_uid(), '2026-12-13') ->> 'review_week')::int = 1, null);
select pg_temp.check('2026-12-13', 're-plan suggestion matches the backlog',
  case
    when (select count(*) from public.problems where status = 'todo' and planned_week <= 1)
         > (select target_new from public.weeks where week_no = 1)
      then engine.replan_suggestion(engine.owner_uid(), 1) ->> 'kind' = 'move_checkpoint'
    when (select count(*) from public.problems where status = 'todo' and planned_week <= 1) = 0
      then engine.replan_suggestion(engine.owner_uid(), 1) ->> 'kind' = 'pull_forward'
    else engine.replan_suggestion(engine.owner_uid(), 1) is null
  end,
  coalesce(engine.replan_suggestion(engine.owner_uid(), 1) ->> 'kind', 'none')
    || ' backlog=' || (select count(*) from public.problems where status = 'todo' and planned_week <= 1));

-- ------------------------------------------------------------------ report
\o

\echo
\echo '== Days (morning email / evening) =='
select to_char(day, 'Dy DD Mon') as date,
       morning ->> 'day_type' as type,
       (morning -> 'capacity' ->> 'new') || '+' || (morning -> 'capacity' ->> 'revise') as cap,
       jsonb_array_length(morning -> 'solve') as solve,
       jsonb_array_length(morning -> 'revise') as revise,
       jsonb_array_length(morning -> 'catch_up' -> 'items') || '/' || (morning -> 'catch_up' ->> 'size') as catchup,
       jsonb_array_length(morning -> 'tonight') as tonight,
       logged, prep_done as prep,
       (evening ->> 'streak') as streak,
       (evening ->> 'nudge') as nudge_930,
       coalesce(morning ->> 'message', '') as message
from sim order by day;

\echo '== First items each morning =='
select to_char(day, 'Dy') as date,
       coalesce((select string_agg(x ->> 'title', '; ') from jsonb_array_elements(morning -> 'solve') x), '-') as solve,
       coalesce((select string_agg((x ->> 'title') || case when (x ->> 'easy_win')::boolean then ' (easy win)' else '' end, '; ')
                 from (select x from jsonb_array_elements(morning -> 'revise') x limit 3) s), '-') as revise_first_3,
       coalesce((select string_agg(x ->> 'title', '; ') from jsonb_array_elements(morning -> 'catch_up' -> 'items') x), '-') as catchup,
       coalesce((select string_agg(x ->> 'title', '; ') from jsonb_array_elements(morning -> 'tonight') x), '-') as tonight
from sim order by day;

\echo '== Week 1 after Sunday =='
select week_no, target_new, done_new, revisions, hours, contest_rank,
       (select count(*) from public.catch_up where status = 'pending') as pile,
       (select count(*) from public.catch_up where status = 'trimmed') as trimmed,
       coalesce(engine.replan_suggestion(engine.owner_uid(), 1) ->> 'kind', 'none') as replan
from public.weeks where week_no = 1;

\echo '== Checks =='
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from checks;
select to_char(day, 'Dy DD') as day, what, got from checks where not ok order by n;

\echo '== Sample: Thursday morning email payload (trimmed) =='
select jsonb_pretty(morning - 'solve' - 'revise' - 'tonight' - 'catch_up' - 'trimmed') from sim where label = 'Thu';

-- leave the copy as it was
rollback;
