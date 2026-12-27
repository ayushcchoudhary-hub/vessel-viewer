"""Stop the scheduled build from publishing a broken page, or a page with less than the published one. Run from pipeline/ after build_page.py."""
import json, os, re, subprocess, sys, datetime
from not_less import less, read
D = json.load(open('data4.json')); bad = []
age = datetime.datetime.now(datetime.timezone.utc) - datetime.datetime.fromisoformat(D['captured'])
if age > datetime.timedelta(hours=2): bad.append(f'data is {age} old: the recorder may be down')
for cid in ('sg', 'hk', 'ldn', 'ny'):
    c = D['cities'].get(cid)
    if not c: bad.append(f'{cid}: missing'); continue
    ships = c['ships']; routed = sum(1 for s in ships if s.get('calls'))
    print(f"{cid}: {len(ships)} ships drawn, {routed} with port calls")
    if len(ships) < 8: bad.append(f'{cid}: only {len(ships)} ships')
if sum(1 for c in D['cities'].values() for s in c['ships'] if s.get('calls')) < 20: bad.append('fewer than 20 ships have port calls: Global Fishing Watch may have failed')
page = '../site/index.html'; size = os.path.getsize(page); html = open(page).read()
print(f'page: {size/1e6:.1f} MB')
if size < 600_000: bad.append('page is under 0.6 MB')
for mark in ('/*DATA*/', '/*REPLAY*/', '/*LAND_URL*/', '/*WORLD110*/'):
    if mark in html: bad.append(f'{mark} was not filled in')
m = re.search(r"const LAND_URL = '/(map/land-50m\.[0-9a-f]{10}\.json)'", html)
if not m or not os.path.exists('../site/' + m.group(1)): bad.append('the detailed map file that the page asks for is missing')
elif 'land' not in json.load(open('../site/' + m.group(1)))['objects']: bad.append('the detailed map file has no land')
new_tl = None
if not os.path.exists('../site/timelapse.json'): bad.append('the replay file is missing')
else:
    new_tl = open('../site/timelapse.json', encoding='utf-8').read()
    replay = json.loads(new_tl)
    for cid in ('sg', 'hk', 'ldn', 'ny'):
        if not replay['areas'].get(cid): bad.append(f'{cid}: no ships in the replay')
for need in ('spotBtn', 'loadLive'):
    if need not in html: bad.append(f'{need} is missing from the page')
published = subprocess.run(['git', 'show', 'HEAD:site/index.html'], capture_output=True, text=True, encoding='utf-8', cwd='..', check=True).stdout
pub_tl_run = subprocess.run(['git', 'show', 'HEAD:site/timelapse.json'], capture_output=True, text=True, encoding='utf-8', cwd='..')
pub_tl = pub_tl_run.stdout if pub_tl_run.returncode == 0 else None
if new_tl is not None:
    worse = less(read(published, pub_tl), read(html, new_tl))
    if worse and os.environ.get('ACCEPT_LESS') == 'true': print('LESS THAN THE PUBLISHED PAGE, accepted by hand:\n- ' + '\n- '.join(worse))
    else: bad += worse
if bad: print('NOT PUBLISHED:\n- ' + '\n- '.join(bad)); sys.exit(1)
print('OK')
