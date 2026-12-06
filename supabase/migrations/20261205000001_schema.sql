-- Cadence schema: tables, constraints, row-level security.
-- Single user in practice, but every row carries user_id and RLS scopes it to auth.uid().

create schema if not exists engine;
revoke all on schema engine from public, anon, authenticated;

-- ---------------------------------------------------------------- config
create table engine.app_config (
  id boolean primary key default true check (id),
  owner_email text not null,
  plan_start date not null default '2026-12-07',
  timezone text not null default 'Asia/Kolkata'
);
-- The only account allowed to sign up. Empty until you set it, so every sign-up is refused:
--   update engine.app_config set owner_email = 'you@example.com';
insert into engine.app_config (owner_email) values ('');

-- ---------------------------------------------------------------- problems
create table public.problems (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_key text not null,                 -- stable key for idempotent seeding
  step int not null,                        -- A2Z step 1..18
  topic text not null,
  title text not null,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  leetcode_url text,
  gfg_url text,
  tuf_url text,
  status text not null default 'todo' check (status in ('todo', 'done', 'skipped')),
  planned_week int check (planned_week between 1 and 16),
  plan_order int,
  pattern text,
  note text,
  is_theory boolean not null default false,
  dup_group text,                           -- near-duplicates share a group (trim rule 3)
  done_on date,
  created_at timestamptz not null default now(),
  unique (user_id, source_key)
);
create index problems_plan_idx on public.problems (user_id, status, planned_week, plan_order);

-- ---------------------------------------------------------------- revision_state
create table public.revision_state (
  problem_id uuid primary key references public.problems (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  interval_step int not null default 0 check (interval_step between 0 and 4), -- 4 = Mastered
  next_due date,                            -- null when Mastered
  confidence int check (confidence between 1 and 3),
  updated_at timestamptz not null default now()
);
create index revision_due_idx on public.revision_state (user_id, next_due);

-- ---------------------------------------------------------------- attempts
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  problem_id uuid not null references public.problems (id) on delete cascade,
  kind text not null check (kind in ('new', 'revision')),
  outcome text not null check (outcome in ('clean', 'struggled', 'failed')),
  day date not null,                        -- plan day (IST) the attempt counts for
  done_at timestamptz not null default clock_timestamp(),
  minutes int check (minutes >= 0),
  prev jsonb not null default '{}'          -- state before this attempt, for undo
);
create index attempts_day_idx on public.attempts (user_id, day);
create index attempts_problem_idx on public.attempts (problem_id, done_at desc);

-- ---------------------------------------------------------------- prep_items
create table public.prep_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_key text not null,
  track text not null check (track in ('CS', 'LLD Foundations', 'LLD Practice', 'HLD Fundamentals',
                                       'HLD Design', 'Behavioral', 'Job Prep', 'Mocks')),
  title text not null,
  planned_week int check (planned_week between 1 and 16),
  plan_order int,
  status text not null default 'todo' check (status in ('todo', 'done', 'skipped')),
  done_on date,
  confidence int check (confidence between 1 and 3),
  notes text,
  body jsonb not null default '{}',         -- STAR: {situation, task, action, result}
  created_at timestamptz not null default now(),
  unique (user_id, source_key)
);

-- ---------------------------------------------------------------- applications
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company text not null,
  role text,
  source text,
  contact text,
  stage text not null default 'Applied' check (stage in ('Applied', 'OA', 'Interviewing', 'Offer', 'Closed')),
  applied_on date,
  next_step text,
  next_step_on date,
  notes text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- days
create table public.days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  day_type text check (day_type in ('normal', 'light', 'comeback', 'off')),
  preset boolean not null default false,    -- day_type set in advance by the user
  planned_count int,
  done_count int,
  minutes int,
  materialized_at timestamptz,              -- plan for the day has been fixed
  rolled_over_at timestamptz,
  primary key (user_id, date)
);

-- The fixed plan for a day. Keeps lists stable while the user taps through them.
create table public.day_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('solve', 'revise', 'catchup', 'tonight')),
  position int not null,
  problem_id uuid references public.problems (id) on delete cascade,
  prep_item_id uuid references public.prep_items (id) on delete cascade,
  easy_win boolean not null default false,
  done_at timestamptz,
  outcome text,
  check ((problem_id is null) <> (prep_item_id is null))
);
create index day_items_day_idx on public.day_items (user_id, date);
create unique index day_items_problem_uq on public.day_items (user_id, date, problem_id) where problem_id is not null;
create unique index day_items_prep_uq on public.day_items (user_id, date, prep_item_id) where prep_item_id is not null;

-- ---------------------------------------------------------------- catch-up pile
create table public.catch_up (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  problem_id uuid not null references public.problems (id) on delete cascade,
  added_on date not null,                   -- the day it was missed
  status text not null default 'pending' check (status in ('pending', 'done', 'trimmed')),
  trim_reason text,
  resolved_on date
);
create unique index catch_up_pending_uq on public.catch_up (user_id, problem_id) where status = 'pending';

-- ---------------------------------------------------------------- weeks / checkpoints
create table public.weeks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_no int not null check (week_no between 1 and 16),
  start_date date not null,
  target_new int not null default 0,
  done_new int not null default 0,
  revisions int not null default 0,
  contest_rank int,
  hours numeric(5, 1) not null default 0,
  notes text,
  checkpoint_date date,
  reviewed_at timestamptz,
  primary key (user_id, week_no)
);

create table public.checkpoints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_key text not null,
  due_on date not null,
  original_due_on date not null,
  title text not null,
  met_on date,
  unique (user_id, source_key)
);

-- ---------------------------------------------------------------- RLS
do $$
declare t text;
begin
  foreach t in array array['problems', 'revision_state', 'attempts', 'prep_items', 'applications',
                           'days', 'day_items', 'catch_up', 'weeks', 'checkpoints'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy "own rows" on public.%I for all to authenticated
                      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Engine-owned tables: clients read them, only engine functions write them.
revoke insert, update, delete on public.attempts, public.revision_state, public.days, public.day_items,
  public.catch_up from authenticated;

-- ---------------------------------------------------------------- sign-up guard
-- Only the owner may create an account (magic link creates the user on first sign-in).
create function engine.guard_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if lower(new.email) is distinct from (select lower(owner_email) from engine.app_config) then
    raise exception 'Sign-ups are closed' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger guard_signup before insert on auth.users
  for each row execute function engine.guard_signup();
