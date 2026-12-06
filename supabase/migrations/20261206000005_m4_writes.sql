-- M4: what the Problems, Prep and Applications screens may write directly.
-- Plan data (problems, prep items, weeks, checkpoints) comes from the seed and the engine.
-- The client may only edit free-text fields; status changes go through engine RPCs so the
-- day plan, revision state and catch-up pile stay consistent. Applications are user-owned: full CRUD.

revoke insert, update, delete on public.problems, public.prep_items, public.weeks, public.checkpoints
  from authenticated;

grant update (note) on public.problems to authenticated;
grant update (notes, body, confidence) on public.prep_items to authenticated;

grant select, insert, update, delete on public.applications to authenticated;
