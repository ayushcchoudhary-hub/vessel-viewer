"""Is Vessel Viewer healthy? Exit code 1 means something needs a look. Uses only the public site, so it can run anywhere.

A shore is live, or it is frozen: it shows the last ships that the recorder heard, with their date. Both are healthy.
Not healthy: a shore with no live ships and no ships in the page, a page or a live API that does not answer, a database near its limit.
tests/page_health.mjs opens the same page in a browser and checks the date labels.
"""
import datetime as dt, json, sys, urllib.request, urllib.error
from rebuild_from_page import parts
SITE = 'https://vessels.ayushcchoudhary.com'
EXPECT_LIVE = ()           # shores that must be live, for example ('sg', 'hk'). Empty since aisstream.io stopped (Dec 2026). Fill it in when a new source runs.
MAX_LIVE_MIN = 20          # the recorder runs every minute
MIN_SHIPS = 8              # the same limit as MIN_LIVE in web/src/live.js and in check_build.py
MAX_PAGE_HOURS = 30        # GitHub's own schedule starts the build, with gaps of 5 to 25 hours (the database clock, migrations/0004, is not installed)
now = dt.datetime.now(dt.timezone.utc); bad = []

def get(path):
    r = urllib.request.Request(SITE + path, headers={'User-Agent': 'vessel-viewer-health/1'})
    return urllib.request.urlopen(r, timeout=60).read().decode('utf-8', 'replace')

page = replay = None
try:
    data, tl, _, _ = parts(get('/'))
    if tl is None: tl = get('/timelapse.json')
    page, replay = json.loads(data), json.loads(tl)
    captured = dt.datetime.fromisoformat(page['captured']); age = (now - captured).total_seconds() / 3600
    print(f"page: data to {captured:%d %b %Y, %H:%M} UTC, {age:.1f} hours ago")
    if EXPECT_LIVE and age > MAX_PAGE_HOURS: bad.append(f'page: built {age:.0f} hours ago (the build did not start, or it failed: see the Actions tab)')
    routed = sum(1 for c in page['cities'].values() for s in c['ships'] if s.get('calls'))
    if routed < 20: bad.append(f'page: only {routed} ships have port calls')
except (Exception, SystemExit) as e:
    bad.append(f'page: {type(e).__name__} {e}')
for area in ('sg', 'hk', 'ldn', 'ny'):
    live = False
    try:
        j = json.loads(get('/api/live?area=' + area)); n = len(j.get('ships') or [])
        age = (now - dt.datetime.fromisoformat(j['at'])).total_seconds() / 60 if j.get('at') else None
        live = n >= MIN_SHIPS and age is not None and age <= MAX_LIVE_MIN
        if live: print(f'{area}: live, {n} ships, last heard {age:.0f} min ago')
        elif area in EXPECT_LIVE: bad.append(f'live {area}: ' + ('no ships' if age is None else f'{n} ships, last position {age:.0f} min old') + ' (the recorder may be down)')
    except Exception as e:
        bad.append(f'live {area}: {type(e).__name__} {e} (the page still shows its last ships, but it cannot go live again)')
    if page is None: continue
    ships = len(page['cities'].get(area, {}).get('ships', [])); tracks = len(replay['areas'].get(area, []))
    if not live: print(f'{area}: frozen, data to {captured:%d %b %Y}, {ships} ships in the page')
    if not live and ships < MIN_SHIPS: bad.append(f'{area}: no live ships, and only {ships} ships in the page. A visitor sees an empty sea')
    if not tracks: bad.append(f'{area}: the replay is empty')
# database size, recorder errors and the build trigger, through a read-only database function (supabase/migrations/0002 and 0004)
SB_URL = 'https://twgfnjrejumoihageznk.supabase.co'; SB_KEY = 'sb_publishable_cV3Qt7i2ubzfdBq-Gq07iw_Q_SryxpR'   # public by design
MAX_DB_MB = 350            # the free limit is 500
try:
    r = urllib.request.Request(SB_URL + '/rest/v1/rpc/db_health', data=b'{}', method='POST',
        headers={'apikey': SB_KEY, 'Authorization': 'Bearer ' + SB_KEY, 'Content-Type': 'application/json'})
    h = json.loads(urllib.request.urlopen(r, timeout=60).read())
    print(f"database: {h['db_mb']:.0f} MB, {h['positions']:,} positions, {h['runs_24h']} recorder runs in 24 h, {h['errors_24h']} errors")
    if h['db_mb'] > MAX_DB_MB: bad.append(f"database is {h['db_mb']:.0f} MB (limit 500): the nightly trim may not be running")
    if EXPECT_LIVE and h['runs_24h'] < 1200: bad.append(f"recorder ran {h['runs_24h']} times in 24 h (expected about 1,440)")
    if EXPECT_LIVE and h['errors_24h'] > 72: bad.append(f"recorder had {h['errors_24h']} errors in 24 h")
    if EXPECT_LIVE and 'trigger' in h:     # supabase/migrations/0004: the database's clock (pg_cron) asks GitHub to start the build and this check
        if (h.get('cron_active') or 0) < 4: bad.append(f"database: {h.get('cron_active')} of 4 cron jobs are active (supabase/cron.sql and migrations/0004)")
        t = h['trigger']; fix = 'See docs/RUNBOOK.md, "The GitHub token"'
        if not t: print('trigger: no answer from GitHub yet')
        else:
            age = (now - dt.datetime.fromisoformat(t['at'])).total_seconds() / 3600
            print(f"trigger: the database asked GitHub for {t['workflow']} {age:.1f} hours ago, answer {t['status']}")
            if t['status'] == -1: bad.append(f"trigger: no GitHub token in Supabase Vault, so only GitHub's own schedule starts the builds, and it skips most runs. {fix}")
            elif t['status'] == 0: print('trigger: GitHub did not answer that request (the page age check catches it if this continues)')
            elif not 200 <= t['status'] < 300: bad.append(f"trigger: GitHub answered {t['status']} when the database asked it to start {t['workflow']} (401, 403 or 404: the token expired or has the wrong permission). {fix}")
            elif age > 6: bad.append(f'trigger: the last answer from GitHub is {age:.0f} hours old (pg_cron or pg_net in Supabase may have stopped)')
    elif EXPECT_LIVE: print('trigger: supabase/migrations/0004 is not installed yet, check skipped')
except urllib.error.HTTPError as e:
    if e.code == 404: print('database: db_health() is not installed yet (supabase/migrations/0002), check skipped')
    else: bad.append(f'database check: HTTP {e.code}')
except Exception as e:
    bad.append(f'database check: {type(e).__name__} {e}')
if bad: print('NEEDS A LOOK:\n- ' + '\n- '.join(bad)); sys.exit(1)
print('OK')
