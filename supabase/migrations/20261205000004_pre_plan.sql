-- Before the plan starts there is nothing to schedule: return a small "starts on" payload
-- instead of fixing an empty day. Overdue items simply roll into the first plan day.
create or replace function public.today_plan(p_date date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := engine.current_uid();
  d date := coalesce(p_date, engine.today());
begin
  if d < engine.plan_start() then
    return jsonb_build_object(
      'date', d,
      'before_start', true,
      'starts_on', engine.plan_start(),
      'days_to_start', engine.plan_start() - d,
      'first_day', (
        select coalesce(jsonb_agg(jsonb_build_object('title', p.title, 'topic', p.topic, 'difficulty', p.difficulty)
                                  order by p.planned_week, p.plan_order), '[]')
        from (select * from public.problems
              where user_id = uid and status = 'todo' and planned_week = 1
              order by plan_order limit 3) p),
      'due_revisions', (select count(*) from public.revision_state r
                        where r.user_id = uid and r.next_due <= engine.plan_start()));
  end if;
  return engine.today_plan(uid, d);
end $$;
