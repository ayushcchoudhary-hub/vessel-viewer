-- Run once after deploying the function. Replace <PROJECT_REF> and <ANON_KEY>.
-- Store the aisstream key first:  select vault.create_secret('<AISSTREAM_KEY>', 'aisstream_key');
select cron.schedule('ais-recorder-every-minute', '* * * * *', $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/ais-recorder',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer <ANON_KEY>"}'::jsonb,
    body := '{}'::jsonb, timeout_milliseconds := 10000)
$$);
select cron.schedule('ais-rollup-nightly', '17 0 * * *', 'select public.rollup_and_trim()');
-- Two more jobs start the GitHub workflows (build-page-every-2-hours, health-check-every-3-hours).
-- supabase/migrations/0004_start_workflows_from_the_database.sql creates them. They need a GitHub token in Vault:
--   select vault.create_secret('<GITHUB_TOKEN>', 'github_actions_token');   -- see docs/RUNBOOK.md, "The GitHub token"
