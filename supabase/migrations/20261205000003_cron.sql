-- Nightly rollover at 00:05 IST (18:35 UTC) for the day that just ended.
create extension if not exists pg_cron;

select cron.schedule('cadence-rollover', '35 18 * * *', $$select engine.rollover_all()$$);
