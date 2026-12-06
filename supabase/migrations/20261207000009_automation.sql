-- M7: automation run log, weekly suggestions ("learning" with approval), job-search settings,
-- target companies and resumes.
-- Scheduled tasks (claude.ai or desktop) reach the database through the Supabase connector as
-- role postgres, so their entry points live in schema engine. The app reads through public RPCs.

-- ================================================================ run log

create table public.task_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  task text not null check (task in ('nightly_close', 'morning_email', 'nudge', 'job_scan', 'weekly_coach')),
  run_date date not null,                -- the plan day the run was for (IST)
  status text not null check (status in ('ok', 'sent', 'skipped', 'error')),
  message text,                          -- one line: what was sent, why skipped, or the error
  detail jsonb,
  created_at timestamptz not null default now()
);
create index task_runs_user_date on public.task_runs (user_id, run_date desc);

alter table public.task_runs enable row level security;
create policy "own rows" on public.task_runs for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.task_runs from anon;
revoke insert, update, delete on public.task_runs from authenticated;

/**
 * Record a run. Called by every scheduled task at the end of its run:
 *   select engine.log_run('morning_email', 'sent', 'W1 D1: 3 new, 4 revisions');
 *   select engine.log_run('nudge', 'skipped', 'Logged 4 items');
 *   select engine.log_run('job_scan', 'error', 'LinkedIn sign-in expired');
 */
create function engine.log_run(p_task text, p_status text, p_message text default null,
                               p_detail jsonb default null, p_date date default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare uid uuid := engine.owner_uid(); rid bigint;
begin
  if uid is null then
    raise exception 'Owner account not found' using errcode = 'P0002';
  end if;
  insert into public.task_runs (user_id, task, run_date, status, message, detail)
  values (uid, p_task, coalesce(p_date, engine.today()), p_status, left(p_message, 500), p_detail)
  returning id into rid;
  return rid;
end $$;

-- The nightly job logs itself: ok, or the error.
create or replace function engine.rollover_all() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid; n int := 0;
begin
  for uid in select distinct user_id from public.problems loop
    perform engine.rollover(uid, engine.today() - 1);
    n := n + 1;
  end loop;
  if engine.owner_uid() is not null then
    perform engine.log_run('nightly_close', 'ok', 'Closed ' || to_char(engine.today() - 1, 'Dy DD Mon'),
                           null, engine.today() - 1);
  end if;
exception when others then
  if engine.owner_uid() is not null then
    perform engine.log_run('nightly_close', 'error', sqlerrm, null, engine.today() - 1);
  end if;
  -- not re-raised: that would roll back the log row too; the error is in task_runs
end $$;

-- ================================================================ job-search settings

create table public.job_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  scan_from date,                        -- job scan runs from this day; null = paused
  experience_years numeric(3, 1) not null default 2.5,
  max_years_required int not null default 4,      -- skip postings asking for more
  min_ctc_lpa int,                                 -- only used when a posting shows pay
  locations text not null default 'Anywhere in India; remote outside India with established companies',
  -- titles the scan searches for; the years asked (max_years_required) decide fit, not the title
  titles text[] not null default array[
    -- general
    'Software Engineer', 'Software Engineer II', 'Software Developer', 'Software Development Engineer', 'SDE 1', 'SDE 2',
    'Member of Technical Staff', 'Product Engineer', 'Application Developer', 'Senior Software Engineer',
    -- full stack
    'Full Stack Engineer', 'Full Stack Developer', '.NET Full Stack Developer', 'MERN Stack Developer',
    -- backend
    'Backend Engineer', 'Backend Developer', '.NET Developer', '.NET Core Developer', 'C# Developer', 'ASP.NET Developer',
    'Node.js Developer', 'API Developer',
    -- frontend
    'Frontend Engineer', 'Frontend Developer', 'UI Engineer', 'React Developer', 'React.js Engineer', 'JavaScript Engineer',
    'TypeScript Developer',
    -- AI application work
    'AI Application Engineer', 'Software Engineer, AI'],
  weights jsonb not null default
    '{"skills": 35, "stack": 15, "seniority": 15, "domain": 10, "location": 10, "company": 10, "freshness": 5}',
  daily_target int not null default 8,             -- jobs to shortlist per scan
  answers jsonb not null default '{}',             -- standard form answers (why switching, joining, ...)
  updated_at timestamptz not null default now()
);
alter table public.job_settings enable row level security;
create policy "own rows" on public.job_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.job_settings from anon;
-- weights change only by accepting a suggestion
revoke insert, update, delete on public.job_settings from authenticated;
grant update (scan_from, experience_years, max_years_required, min_ctc_lpa, locations, titles, daily_target, answers)
  on public.job_settings to authenticated;

-- ================================================================ companies

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  category text,                         -- Target list group, or Remote
  careers_url text,
  remote_friendly boolean not null default false,
  priority int not null default 2 check (priority between 1 and 3),   -- 1 dream, 2 target, 3 practice
  excluded boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
alter table public.companies enable row level security;
create policy "own rows" on public.companies for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.companies from anon;

alter table public.applications add column company_id uuid references public.companies (id) on delete set null;
create index applications_company on public.applications (company_id);

-- ================================================================ resumes

create table public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,                    -- e.g. backend-dotnet-v4
  kind text not null default 'tailored' check (kind in ('master', 'tailored')),
  target text,                           -- role or company it was made for
  overleaf_url text,
  pdf_url text,
  changes text,                          -- what was changed from the master, in a few lines
  status text not null default 'draft' check (status in ('draft', 'approved', 'retired')),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
alter table public.resumes enable row level security;
create policy "own rows" on public.resumes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.resumes from anon;

alter table public.applications add column resume_id uuid references public.resumes (id) on delete set null;

-- ================================================================ suggestions (weekly coach)

create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('revision_boost', 'match_weights', 'note')),
  week_no int,
  title text not null,
  body text,
  payload jsonb not null default '{}',
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'dismissed')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.suggestions enable row level security;
create policy "own rows" on public.suggestions for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.suggestions from anon;
revoke insert, update, delete on public.suggestions from authenticated;

/**
 * What the weekly coach reads. Pure facts; the coach turns them into suggestions.
 *   weak_topics: topics with >= 3 attempts in the last 14 days and >= 40% struggled/failed
 *   applications: interview rate by match band, source and referral
 */
create function engine.weekly_insights(d date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := engine.owner_uid(); d0 date := coalesce(d, engine.today());
begin
  return jsonb_build_object(
    'date', d0,
    'plan_week', engine.plan_week(d0),
    'weak_topics', coalesce((
      select jsonb_agg(t order by t.miss_rate desc, t.attempts desc) from (
        select p.topic, p.step, count(*) attempts,
               count(*) filter (where a.outcome <> 'clean') misses,
               round(count(*) filter (where a.outcome <> 'clean')::numeric / count(*), 2) miss_rate,
               (select jsonb_agg(q.id) from public.problems q join public.revision_state r on r.problem_id = q.id
                where q.user_id = uid and q.topic = p.topic and r.confidence < 3) weak_problem_ids
        from public.attempts a join public.problems p on p.id = a.problem_id
        where a.user_id = uid and a.day > d0 - 14 and a.day <= d0
        group by p.topic, p.step
        having count(*) >= 3 and count(*) filter (where a.outcome <> 'clean')::numeric / count(*) >= 0.4) t), '[]'),
    'applications', jsonb_build_object(
      'applied', (select count(*) from public.applications where user_id = uid and stage <> 'Shortlisted'),
      'by_match', coalesce((
        select jsonb_agg(b) from (
          select case when match_score >= 80 then '80+' when match_score >= 60 then '60-79' else 'below 60' end band,
                 count(*) applied,
                 count(*) filter (where interview_on is not null or offer_on is not null
                                  or stage in ('Interviewing', 'Offer')) interviews
          from public.applications
          where user_id = uid and entry_type = 'automated' and stage <> 'Shortlisted' and match_score is not null
          group by 1) b), '[]'),
      'by_referral', coalesce((
        select jsonb_agg(b) from (
          select referral, count(*) applied,
                 count(*) filter (where interview_on is not null or stage in ('Interviewing', 'Offer')) interviews
          from public.applications where user_id = uid and stage <> 'Shortlisted' group by referral) b), '[]')),
    'weights', (select weights from public.job_settings where user_id = uid),
    'open_suggestions', (select count(*) from public.suggestions where user_id = uid and status = 'proposed'));
end $$;

/** The coach adds a suggestion. Same kind + title in the same week is ignored (safe to re-run). */
create function engine.add_suggestion(p_kind text, p_title text, p_body text, p_payload jsonb default '{}')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := engine.owner_uid(); w int := engine.plan_week(engine.today()); sid uuid;
begin
  if p_kind = 'match_weights' and (
       select coalesce(sum(value::numeric), 0) from jsonb_each_text(p_payload -> 'weights')) <> 100 then
    raise exception 'Weights must add up to 100' using errcode = '22023';
  end if;
  select id into sid from public.suggestions
  where user_id = uid and kind = p_kind and title = p_title and week_no = w;
  if sid is null then
    insert into public.suggestions (user_id, kind, week_no, title, body, payload)
    values (uid, p_kind, w, p_title, p_body, coalesce(p_payload, '{}'))
    returning id into sid;
  end if;
  return sid;
end $$;

/** Accept or dismiss. Accepting applies it: revisions come due tomorrow, or the job weights change. */
create function engine.decide_suggestion(uid uuid, sid uuid, accept boolean, d date) returns jsonb
language plpgsql set search_path = '' as $$
declare s public.suggestions; n int := 0;
begin
  select * into s from public.suggestions where id = sid and user_id = uid for update;
  if not found then
    raise exception 'Suggestion not found' using errcode = 'P0002';
  end if;
  if s.status <> 'proposed' then
    raise exception 'Already decided' using errcode = '22023';
  end if;
  if accept and s.kind = 'revision_boost' then
    update public.revision_state r set next_due = d + 1, updated_at = now()
    where r.user_id = uid and r.interval_step < 4
      and r.problem_id in (select (jsonb_array_elements_text(s.payload -> 'problem_ids'))::uuid)
      and (r.next_due is null or r.next_due > d + 1);
    get diagnostics n = row_count;
  elsif accept and s.kind = 'match_weights' then
    update public.job_settings set weights = s.payload -> 'weights', updated_at = now() where user_id = uid;
  end if;
  update public.suggestions set status = case when accept then 'accepted' else 'dismissed' end, decided_at = now()
  where id = sid;
  return jsonb_build_object('status', case when accept then 'accepted' else 'dismissed' end, 'moved', n);
end $$;

create function public.decide_suggestion(p_id uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return engine.decide_suggestion(engine.current_uid(), p_id, p_accept, engine.today());
end $$;

-- ================================================================ automation status for the app

create function public.automation(p_days int default 14) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'today', engine.today(),
    'runs', coalesce((
      select jsonb_agg(jsonb_build_object('task', r.task, 'date', r.run_date, 'status', r.status,
                                          'message', r.message, 'at', r.created_at) order by r.created_at)
      from public.task_runs r
      where r.user_id = engine.current_uid() and r.run_date > engine.today() - greatest(p_days, 1)), '[]'),
    'cron', (select jsonb_build_object('schedule', j.schedule, 'active', j.active,
                                       'last_run', (select max(d.start_time) from cron.job_run_details d where d.jobid = j.jobid),
                                       'last_status', (select d.status from cron.job_run_details d where d.jobid = j.jobid
                                                       order by d.start_time desc limit 1))
             from cron.job j where j.jobname = 'cadence-rollover'),
    'scan_from', (select scan_from from public.job_settings where user_id = engine.current_uid()),
    -- the first day each task reported: days before it are "not set up yet", not "missing"
    'first_runs', coalesce((select jsonb_object_agg(f.task, f.d) from (
      select task, min(run_date) d from public.task_runs where user_id = engine.current_uid() group by task) f), '{}'))
$$;

-- ================================================================ grants

revoke all on function engine.log_run(text, text, text, jsonb, date), engine.weekly_insights(date),
  engine.add_suggestion(text, text, text, jsonb), engine.decide_suggestion(uuid, uuid, boolean, date)
  from public, anon, authenticated;
revoke all on function public.decide_suggestion(uuid, boolean), public.automation(int) from public, anon;
grant execute on function public.decide_suggestion(uuid, boolean), public.automation(int) to authenticated, service_role;

-- Settings row for the owner, if the owner exists already (new installs get it from seed).
insert into public.job_settings (user_id)
select engine.owner_uid() where engine.owner_uid() is not null
on conflict do nothing;

-- Applications link themselves to a target company by name (case-insensitive) when not set.
create or replace function engine.application_dates() returns trigger
language plpgsql set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if new.company_id is null then
    select c.id into new.company_id from public.companies c
    where c.user_id = new.user_id and lower(c.name) = lower(btrim(new.company)) limit 1;
  end if;
  if new.stage <> 'Shortlisted' and new.applied_on is null then new.applied_on := d; end if;
  if new.stage = 'OA' and new.oa_on is null then new.oa_on := d; end if;
  if new.stage = 'Interviewing' and new.interview_on is null then new.interview_on := d; end if;
  if new.stage = 'Offer' and new.offer_on is null then new.offer_on := d; end if;
  if new.stage = 'Closed' and new.closed_on is null then new.closed_on := d; end if;
  if new.stage <> 'Closed' then new.closed_on := null; new.closed_reason := null; end if;
  new.updated_at := now();
  return new;
end $$;
