-- Edits and deletes as POST RPCs.
-- Some networks (office proxies, firewalls, antivirus HTTPS scanning) let GET and POST through but drop
-- PATCH and DELETE, which broke saving notes and settings while every read worked. These functions do
-- the same edits over POST. They are SECURITY INVOKER: row-level security and the column grants still
-- decide what the caller may change (for example, job_settings.weights stays read-only).

-- Problems: the note and the two practice links are editable.
grant update (note, leetcode_url, gfg_url) on public.problems to authenticated;

/** Update listed columns of one row the caller owns. p_patch keys are column names. */
create function public.patch_row(p_table text, p_id uuid, p_patch jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare cols text; rid uuid;
begin
  if p_table not in ('problems', 'prep_items', 'applications', 'companies', 'resumes') then
    raise exception 'Table % cannot be edited', p_table using errcode = '42501';
  end if;
  if jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Patch must be an object' using errcode = '22023';
  end if;
  select string_agg(format('%I', k), ', ') into cols from jsonb_object_keys(p_patch) k;
  if cols is null then
    return p_id;
  end if;
  execute format(
    'update public.%1$I t set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $1)) where t.id = $2 returning t.id',
    p_table, cols)
  using p_patch, p_id into rid;
  if rid is null then
    raise exception 'Row not found' using errcode = 'P0002';
  end if;
  return rid;
end $$;

/** Delete one row the caller owns. Only applications and resumes can be deleted from the app. */
create function public.delete_row(p_table text, p_id uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare rid uuid;
begin
  if p_table not in ('applications', 'resumes') then
    raise exception 'Table % cannot be deleted from', p_table using errcode = '42501';
  end if;
  execute format('delete from public.%I t where t.id = $1 returning t.id', p_table) using p_id into rid;
  if rid is null then
    raise exception 'Row not found' using errcode = 'P0002';
  end if;
  return rid;
end $$;

/** Update the caller's job-scan settings (only the columns granted to the app). */
create function public.patch_job_settings(p_patch jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare cols text; n int;
begin
  if jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Patch must be an object' using errcode = '22023';
  end if;
  select string_agg(format('%I', k), ', ') into cols from jsonb_object_keys(p_patch) k;
  if cols is null then
    return;
  end if;
  execute format(
    'update public.job_settings t set (%1$s, updated_at) = (select %1$s, now() from jsonb_populate_record(null::public.job_settings, $1)) where t.user_id = (select auth.uid())',
    cols)
  using p_patch;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'Settings not found' using errcode = 'P0002';
  end if;
end $$;

grant update (updated_at) on public.job_settings to authenticated;

revoke all on function public.patch_row(text, uuid, jsonb), public.delete_row(text, uuid), public.patch_job_settings(jsonb)
  from public, anon;
grant execute on function public.patch_row(text, uuid, jsonb), public.delete_row(text, uuid), public.patch_job_settings(jsonb)
  to authenticated;
