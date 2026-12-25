#!/usr/bin/env bash
# Commit one date when the last commit is 45 days old or more, so that GitHub keeps the schedules on. Run from the top of the repo.
set -euo pipefail
age=$(( ( $(date +%s) - $(git log -1 --format=%ct) ) / 86400 ))
if [ "$age" -lt 45 ]; then echo "Last commit: $age days ago. Nothing to do."; exit 0; fi
date -u +%F > docs/heartbeat.txt
git add docs/heartbeat.txt
git -c user.name="vessel-viewer build" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -q -m "Keep the schedules on: no commit for $age days"
git push
