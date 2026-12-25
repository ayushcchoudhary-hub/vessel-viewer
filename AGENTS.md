# AGENTS.md

<!-- rules-block:start (the doctor keeps this block. Do not edit it here.) -->
Read `preferences.md` in the private repo `ayushcchoudhary-hub/agent-config` first.
If you cannot read it, these rules apply: Simplified Technical English. Lead with the answer.
Never invent a fact. Ayush's request is his go: you may push to `main`. A pull request is optional. A stricter rule in this repo's own file wins.
No secrets in the repo. Never spend money, message a person, delete data or make a repo public without his word for that step. Give a receipt with a link.
<!-- rules-block:end -->

## What this repo is
Vessel Viewer: live ships seen from a shore, on public data. The site is vessels.ayushcchoudhary.com. Read `README.md` first.

## How to run and test
See `README.md` and the runbook in `docs/`.

## Rules for this repo only
- This repo is public. Put no private detail, no key and no personal note in it.
- Two workflows run on a schedule: `build.yml` and `health.yml`. Do not change their schedule without Ayush's word.
- `site/index.html` is the only copy of its last picture. Do not replace it with less (`docs/RUNBOOK.md`).

## Where things are
- `site/`: the page that Vercel serves.
- `pipeline/`: the data build.
- `supabase/`: the database files.
- `docs/`: the runbook and notes.
