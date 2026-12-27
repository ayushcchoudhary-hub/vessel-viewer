"""Build the page from web/src and the data files: site/index.html, site/timelapse.json with the 24 h replay,
and site/map/ with the detailed world map.
The map's file name has a hash of its content, so a browser can keep it for a year (site/vercel.json).

Run from pipeline/ after build4.py and timelapse.py.
NODE_MODULES must point at a folder with world-atlas, d3 and topojson-client.
"""
import datetime, glob, hashlib, json, os
W = os.environ.get('NODE_MODULES', 'node_modules/')
SRC = '../web/src/'
D = json.load(open('data4.json'))
for c in D['cities'].values():
    c.pop('allShips', None)
D.pop('board', None)
land = open(W + 'world-atlas/land-50m.json').read().strip()
land_url = f"/map/land-50m.{hashlib.sha256(land.encode()).hexdigest()[:10]}.json"
os.makedirs('../site/map', exist_ok=True)
for old in glob.glob('../site/map/land-50m.*.json'):
    if not land_url.endswith(os.path.basename(old)): os.remove(old)
open('../site' + land_url, 'w').write(land)
replay = open('timelapse.json').read()
open('../site/timelapse.json', 'w').write(replay)
tl = json.loads(replay)
tl_start = datetime.datetime.fromisoformat(tl['meta']['start'].replace('Z', '+00:00'))
bucket = tl['meta']['bucket']
summary = {}   # what the page's text says before (or without) the replay file
for cid, ships in tl['areas'].items():
    first, last = min(s[4][0] for s in ships), max(s[4][-3] for s in ships)   # s[4] is time step, lon, lat, time step, lon, lat, ...
    t0 = (tl_start + datetime.timedelta(seconds=first * bucket)).isoformat().replace('+00:00', 'Z')
    t1 = (tl_start + datetime.timedelta(seconds=last * bucket)).isoformat().replace('+00:00', 'Z')
    summary[cid] = {'ships': len(ships), 'hours': max(1, int((last - first) / 6 + .5)), 'start': t0, 'end': t1}
js = lambda f: open(SRC + f).read()
html = '\n;'.join(js(f) for f in ['head.html', 'core.js', 'partA.js', 'horizon.js', 'globe.js', 'partB.js', 'flow.js', 'live.js', 'spot.js', 'partC.js'])
html = (html.replace('/*DATA*/', json.dumps(D, separators=(',', ':')))
            .replace('/*REPLAY*/', json.dumps(summary, separators=(',', ':')))
            .replace('/*LAND_URL*/', land_url)
            .replace('/*WORLD110*/', open(W + 'world-atlas/land-110m.json').read()))
open('../web/vessel-viewer.html', 'w').write(html)
open('../site/index.html', 'w').write(html)  # the deployed page
print(len(html), 'bytes')
