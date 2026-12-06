-- Applications v2: manual vs automated entries, job details, and the dates analytics need.
--   entry_type   manual (added by you) | automated (found or applied by the Claude job task)
--   Shortlisted  new first stage: a matched job not applied yet (referral suggestions wait here)
--   oa_on / interview_on / offer_on / closed_on  set once, the first time the stage is reached

alter table public.applications drop constraint applications_stage_check;
alter table public.applications
  add constraint applications_stage_check
    check (stage in ('Shortlisted', 'Applied', 'OA', 'Interviewing', 'Offer', 'Closed')),
  add column entry_type text not null default 'manual' check (entry_type in ('manual', 'automated')),
  add column job_url text,
  add column location text,
  add column match_score int check (match_score between 0 and 100),
  add column match_notes text,
  add column referral boolean not null default false,
  add column resume_version text,
  add column oa_on date,
  add column interview_on date,
  add column offer_on date,
  add column closed_on date,
  add column closed_reason text check (closed_reason in ('Rejected', 'No response', 'Withdrawn', 'Declined offer', 'Accepted offer')),
  add column updated_at timestamptz not null default now();

/**
 * Stamp the first date each stage is reached (IST). Skipped stages stay null, so "interview calls"
 * counts real interviews. Applied date defaults to the day the job leaves Shortlisted.
 * Leaving Closed clears the close date and reason.
 */
create function engine.application_dates() returns trigger
language plpgsql set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if new.stage <> 'Shortlisted' and new.applied_on is null then new.applied_on := d; end if;
  if new.stage = 'OA' and new.oa_on is null then new.oa_on := d; end if;
  if new.stage = 'Interviewing' and new.interview_on is null then new.interview_on := d; end if;
  if new.stage = 'Offer' and new.offer_on is null then new.offer_on := d; end if;
  if new.stage = 'Closed' and new.closed_on is null then new.closed_on := d; end if;
  if new.stage <> 'Closed' then new.closed_on := null; new.closed_reason := null; end if;
  new.updated_at := now();
  return new;
end $$;

create trigger application_dates before insert or update on public.applications
  for each row execute function engine.application_dates();
