# Daily check

Ayush has a scheduled task in Claude ("Vessel Viewer daily check", 08:37 London time, push notification).
It is a second pair of eyes on top of `health.yml`.

The steps are in this file, not in the task. Any Claude account can do the check: the repo, the site and the
database's health function are public, so the check needs no login and no connector.

## The prompt for the scheduled task

If the Claude account changes or the task is lost, create a new daily scheduled task with this prompt:

```
Daily health check for Ayush's Vessel Viewer. The steps and the rules are in docs/daily-check-prompt.md in the public repo https://github.com/ayushcchoudhary-hub/vessel-viewer (branch main). Read that file and docs/RUNBOOK.md, then do the check as written there.
```

## The check

1. Get the repo (`git clone --depth 1 https://github.com/ayushcchoudhary-hub/vessel-viewer`) and run
   `python3 pipeline/health.py`. It needs only Python 3 and the internet. It checks:
   - each of the four shores: `live`, or `frozen, data to <date>`. **Both are healthy.** aisstream.io ends on 31 Dec 2026, so `frozen` is the normal state after that,
   - the ships, the port calls and the replay in the page. A shore with no live ships and no ships in the page is a fault,
   - the live API: an error is a fault, an empty answer is not,
   - the database size (free limit 500 MB, alarm above 350 MB).
   The page age, the recorder and the cron jobs count only for the shores in `EXPECT_LIVE` in the script.

   The last line is `OK`, or `NEEDS A LOOK:` with one line for each problem. The limits are in the script.
   If the script cannot run, do the same checks by hand: read the script for the addresses and the limits.
2. GitHub Actions: read `https://api.github.com/repos/ayushcchoudhary-hub/vessel-viewer/actions/runs?per_page=30`
   (public, no login). Look at the runs of "Build page" and "Health check" in the last 24 hours.
   - Note each run that failed. Read its log for the cause if you have a GitHub login. If you do not, the `NEEDS A LOOK` lines from step 1 usually give the cause.
   - Count the "Build page" runs. GitHub's own schedule starts 1 to 3 a day, which is fine. A green run of a few seconds that says `No build: ...` is healthy: there is no new data.
3. For each problem, find the cause and the fix in `docs/RUNBOOK.md`, "If the health check fails".

## The rules

- This is a read-only check. Do not push code, change settings, run migrations, or start or re-run workflows. If something is wrong, say what is wrong, the likely cause, and the fix you propose, and wait for Ayush.
- Write to Ayush in ASD-STE100 Simplified Technical English: short sentences, lead with the answer.
- If everything is healthy, reply with one line: "Vessel Viewer is healthy." plus the database size and the date of the data. Do not write more.
- If something is wrong, lead with the problem in one sentence, then at most five short bullets.
- Never print tokens or keys.
