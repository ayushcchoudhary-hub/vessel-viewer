-- The database's clock starts the GitHub workflows.
--
-- Why: GitHub drops most scheduled runs of this repo. In November 2026 it ran 2 to 4 of the 12 daily
-- "Build page" runs. From 1 December it ran 1 each day, so the page was more than 20 hours old each night
-- and the health check failed. No build failed: the runs did not start.
-- pg_cron in this database does not miss runs (1,440 of 1,440 recorder runs each day). So pg_cron now asks
-- GitHub to start each run (workflow_dispatch). The schedules in the workflow files stay as a fallback.
--
-- Needs one secret in Vault: a fine-grained GitHub token for this repo only, with "Actions: read and write".
--   select vault.create_secret('<TOKEN>', 'github_actions_token');
-- Without the token, start_workflow() sends nothing and the health check says so.
-- See docs/RUNBOOK.md, "The GitHub token".

-- One row for each request to GitHub. The health check reads the last answer through db_health().
create table if not exists public.workflow_triggers (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  workflow text not null,
  request_id bigint,   -- the pg_net request
  status integer,      -- GitHub's answer: 204 = the run started, 401 or 403 = the token is bad, 0 = no answer, -1 = no token in Vault
  note text
);
alter table public.workflow_triggers enable row level security;   -- no policy: only the database reads and writes it
revoke all on public.workflow_triggers from anon, authenticated;

create or replace function public.start_workflow(wf text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  token text;
  req bigint;
begin
  if wf not in ('build.yml', 'health.yml') then
    raise exception 'unknown workflow: %', wf;
  end if;

  -- GitHub's answers to the earlier requests (pg_net keeps each answer for 6 hours)
  update workflow_triggers t
     set status = coalesce(r.status_code, 0),
         note = case when r.status_code between 200 and 299 then null
                     else left(coalesce(r.error_msg, r.content, 'no answer'), 200) end
    from net._http_response r
   where t.status is null and t.request_id = r.id;
  delete from workflow_triggers where at < now() - interval '14 days';

  select decrypted_secret into token from vault.decrypted_secrets where name = 'github_actions_token' limit 1;
  if token is null or token = '' then
    insert into workflow_triggers (workflow, status, note) values (wf, -1, 'no github_actions_token in Vault');
    return 'no token';
  end if;
  delete from workflow_triggers where status = -1;   -- the token is there now

  select net.http_post(
    url := 'https://api.github.com/repos/ayushcchoudhary-hub/vessel-viewer/actions/workflows/' || wf || '/dispatches',
    body := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'Content-Type', 'application/json',
      'User-Agent', 'vessel-viewer-clock'),
    timeout_milliseconds := 15000) into req;
  insert into workflow_triggers (workflow, request_id) values (wf, req);
  return 'asked';
end
$function$;

-- Only the database itself (pg_cron) may start a workflow.
revoke all on function public.start_workflow(text) from public, anon, authenticated;

-- db_health() also reports the cron jobs and GitHub's last answer. Public on purpose, and it shows no secret.
create or replace function public.db_health()
returns json
language sql
stable
security definer
set search_path to 'public'
as $function$
  select json_build_object(
    'db_mb', round(pg_database_size(current_database()) / 1048576.0),
    'positions', (select greatest(reltuples, 0)::bigint from pg_class where oid = 'public.positions'::regclass),
    'last_position', (select max(ts) from positions where area = 'sg'),
    'runs_24h', (select count(*) from runs where started > now() - interval '24 hours'),
    'errors_24h', (select count(*) from runs where started > now() - interval '24 hours' and error is not null),
    'cron_active', (select count(*) from cron.job where active),
    'trigger', (select json_build_object('at', t.at, 'workflow', t.workflow, 'status', t.status)
                  from workflow_triggers t where t.status is not null order by t.id desc limit 1));
$function$;

-- Same minutes as the schedules in .github/workflows. A second call with the same name replaces the job.
select cron.schedule('build-page-every-2-hours', '17 */2 * * *', $$select public.start_workflow('build.yml')$$);
select cron.schedule('health-check-every-3-hours', '47 */3 * * *', $$select public.start_workflow('health.yml')$$);
