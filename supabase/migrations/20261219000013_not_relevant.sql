-- "Not relevant": the owner rejects a suggested job and says why. The job scan reads these notes
-- before every run. Such a job was never applied to, so it must not count as an application.

alter table public.applications
  add column relevance_note text,
  drop constraint applications_closed_reason_check,
  add constraint applications_closed_reason_check check (closed_reason in
    ('Rejected', 'No response', 'Withdrawn', 'Declined offer', 'Accepted offer', 'Not relevant'));

-- The job scan stores each company's public ATS feed here once it finds it.
alter table public.companies add column ats_api_url text;

create or replace function engine.application_dates() returns trigger
language plpgsql set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if new.company_id is null then
    select c.id into new.company_id from public.companies c
    where c.user_id = new.user_id and lower(c.name) = lower(btrim(new.company)) limit 1;
  end if;
  if new.stage <> 'Shortlisted' and new.applied_on is null
     and new.closed_reason is distinct from 'Not relevant' then new.applied_on := d; end if;
  if new.stage = 'OA' and new.oa_on is null then new.oa_on := d; end if;
  if new.stage = 'Interviewing' and new.interview_on is null then new.interview_on := d; end if;
  if new.stage = 'Offer' and new.offer_on is null then new.offer_on := d; end if;
  if new.stage = 'Closed' and new.closed_on is null then new.closed_on := d; end if;
  if new.stage <> 'Closed' then new.closed_on := null; new.closed_reason := null; end if;
  new.updated_at := now();
  return new;
end $$;

-- weekly_insights: count only jobs that were really applied to.
do $do$
declare def text := pg_get_functiondef('engine.weekly_insights(date)'::regprocedure);
begin
  execute replace(def, 'stage <> ''Shortlisted''', 'stage <> ''Shortlisted'' and applied_on is not null');
end $do$;

-- Postings asking for more than 3 years are not relevant.
alter table public.job_settings alter column max_years_required set default 3;
update public.job_settings set max_years_required = 3, daily_target = 5, updated_at = now();
