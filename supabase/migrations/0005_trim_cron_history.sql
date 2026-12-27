-- Keep 7 days of the cron run history.
--
-- Why: pg_cron writes one row to cron.job_run_details for each run and never deletes one. The recorder runs each minute,
-- so the table grows by about 1,440 rows (2.3 MB) a day. On 25 December 2026 it was about half of the database.
-- What goes: run logs only (time, status, message). No ship data.
-- The space is used again for new rows. The database file does not shrink: that needs VACUUM FULL, which this file does not do.
-- Safe to run again: a second call with the same name replaces the job.
-- To stop it: select cron.unschedule('trim-cron-history-nightly');
select cron.schedule('trim-cron-history-nightly', '37 0 * * *',
  $$delete from cron.job_run_details where coalesce(end_time, start_time) < now() - interval '7 days'$$);
