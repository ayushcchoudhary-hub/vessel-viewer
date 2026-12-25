# Vessel Viewer: how it stays alive

## What runs, and where

| Part | Where | How often | What it does |
|---|---|---|---|
| Recorder | Supabase (`ais-recorder-every-minute`) | every minute | Listens to ship radio (aisstream) and stores positions |
| Trim | Supabase (`ais-rollup-nightly`) | 00:17 UTC | Keeps at most 10 days and at most 1.8 million positions (about 250 MB). Oldest rows go first. |
| Clock (not installed) | Supabase (`build-page-every-2-hours`, `health-check-every-3-hours`) | every 2 and 3 hours | Asks GitHub to start "Build page" and "Health check". See "Why the database starts the GitHub runs". |
| Live API | Vercel (`site/api/live.js`) | on each visit, cached 60 s | Latest position of each ship in the last 30 minutes |
| Build | GitHub Actions (`build.yml`) | GitHub's schedule: every 2 hours planned, 1 to 3 a day in practice | Rebuilds the page: ships, port calls (Global Fishing Watch), routes. Commits `site/index.html` and `site/map/`. Vercel deploys it. |
| Health check | GitHub Actions (`health.yml`) | GitHub's schedule: every 3 hours planned, fewer in practice | Runs `pipeline/health.py`. Fails, and GitHub emails the owner, if the live API or the page is stale, the database is over 350 MB, the recorder has stopped, or the Clock cannot start the runs |
| Daily check | Claude scheduled task | 08:37 London | A second look, with a push notification. The steps are in `docs/daily-check-prompt.md`. |

The live positions do not depend on GitHub.

## Why the database starts the GitHub runs

**Not installed (17 Dec 2026).** The owner accepted GitHub's own schedule: the page can be up to about a day old, and the health check allows 30 hours. The live positions are not affected, and the page shows "Data as of" next to the LIVE badge. To turn the clock on, apply `0004` and add the token below.

GitHub drops most scheduled runs of this repo. In November 2026 it ran 2 to 4 of the 12 daily builds. From 1 December 2026 it ran 1 each day. The page was then more than 20 hours old each night and the health check failed. No build failed: the runs did not start.

The cron jobs in Supabase do not miss runs. So the database asks GitHub to start each run (`start_workflow()` in `supabase/migrations/0004_start_workflows_from_the_database.sql`). The schedules in the workflow files stay as a fallback. A run that the database started shows `workflow_dispatch` as its event in the Actions tab.

## The GitHub token

The database needs a GitHub token to start a run. The token lives only in Supabase Vault. Do not put it in the repo or in a chat.

Create it (also when it expires):

1. GitHub, Settings, Developer settings, Personal access tokens, Fine-grained tokens, "Generate new token".
2. Repository access: "Only select repositories", `vessel-viewer`. Permissions: Repository, "Actions", "Read and write". No other permission.
3. Supabase, SQL editor. The first time:
   `select vault.create_secret('<TOKEN>', 'github_actions_token');`
   To replace an expired token:
   `select vault.update_secret((select id from vault.secrets where name = 'github_actions_token'), '<TOKEN>');`
4. Test: `select public.start_workflow('health.yml');` A "Health check" run starts in the Actions tab in less than a minute.

To see GitHub's last answers: `select at, workflow, status, note from public.workflow_triggers order by id desc limit 10;` 204 is good.

## What the visitor sees when something stops

- Recorder or aisstream down: the badge changes from LIVE to `DATA TO <date, time>`, the time of the last build. Each other label carries that date too. When the data is more than 48 hours old, one line says that the feed has stopped. Old positions are never shown as live.
- Fewer than 8 ships live off a shore: the page keeps the last build for that shore.
- Build fails: nothing is published. The last good page stays, with live positions on top.

## If the health check fails

1. `live <shore>: last position is N min old`. Look at the `runs` table in Supabase for errors. Check that aisstream.io is up and the key is valid.
2. `page: built N hours ago`. Open the Actions tab and look at the last "Build page" runs.
   - A run failed: read its log and re-run it. Common causes: Supabase timeout (re-run), Global Fishing Watch error (re-run later), token expired (`GFW_TOKEN` secret).
   - There is no run every 2 hours: the Clock did not start them. See the `trigger:` line of the health check and item 4.
3. `live <shore>: HTTPError`. Check the Vercel deployment and its function logs.
4. `trigger: ...`. The database cannot start the GitHub runs.
   - `no GitHub token in Supabase Vault`, or GitHub answered 401, 403 or 404: make a new token ("The GitHub token").
   - `the last answer from GitHub is N hours old`, or fewer than 4 cron jobs are active: in Supabase, look at `select jobname, active from cron.job;` and run `supabase/migrations/0004_start_workflows_from_the_database.sql` again. It is safe to run again.

## Things to watch (not automatic)

- Supabase pauses free projects that get no use. The recorder keeps it in use.
- GitHub turns off schedules in repos with no activity for 60 days. The build's own commits count as activity.
- Hong Kong vessel lists: each build downloads fresh files (`fetch_feed.py`). If the Marine Department site is down, the build uses the last copy in `pipeline/feed/`.
- Keys: `GFW_TOKEN` (GitHub secret), `OPENROUTER_API_KEY` (Vercel, only for the hidden photo step), the aisstream key and `github_actions_token` (Supabase Vault). A GitHub token with an expiry date stops on that date: the health check then shows `trigger: GitHub answered 401`.

## Run the build by hand

Actions tab, "Build page", "Run workflow". Or from `pipeline/`, the commands in `build.yml`.
