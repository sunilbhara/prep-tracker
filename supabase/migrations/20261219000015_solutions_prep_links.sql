-- Submitted solutions, prep resource links, and an editable TUF link.

grant update (tuf_url) on public.problems to authenticated;

alter table public.prep_items
  add column notes_url text,
  add column video_url text,
  add column github_url text;
grant update (notes_url, video_url, github_url) on public.prep_items to authenticated;

-- One row per submission. revision_note is written by the weekly solution-notes task.
create table public.solutions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  problem_id uuid not null references public.problems (id) on delete cascade,
  language text not null default 'C++',
  code text not null check (length(code) between 1 and 50000),
  revision_note text,
  noted_at timestamptz,
  created_at timestamptz not null default now()
);
create index solutions_problem_idx on public.solutions (problem_id, created_at desc);
alter table public.solutions enable row level security;
create policy "own rows" on public.solutions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.problems p where p.id = problem_id and p.user_id = (select auth.uid())));
revoke all on public.solutions from anon;
revoke update on public.solutions from authenticated;

-- delete_row also removes a solution.
create or replace function public.delete_row(p_table text, p_id uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare rid uuid;
begin
  if p_table not in ('applications', 'resumes', 'solutions') then
    raise exception 'Table % cannot be deleted from', p_table using errcode = '42501';
  end if;
  execute format('delete from public.%I t where t.id = $1 returning t.id', p_table) using p_id into rid;
  if rid is null then
    raise exception 'Row not found' using errcode = 'P0002';
  end if;
  return rid;
end $$;

alter table public.task_runs drop constraint task_runs_task_check,
  add constraint task_runs_task_check
    check (task in ('nightly_close', 'morning_email', 'nudge', 'job_scan', 'weekly_coach', 'solution_notes'));
