"""Build the page from web/src and the data files: site/index.html, and site/map/ with the detailed world map.
The map's file name has a hash of its content, so a browser can keep it for a year (site/vercel.json).

Run from pipeline/ after build4.py and timelapse.py.
NODE_MODULES must point at a folder with world-atlas, d3 and topojson-client.
"""
import glob, hashlib, json, os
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
js = lambda f: open(SRC + f).read()
html = '\n;'.join(js(f) for f in ['head.html', 'core.js', 'partA.js', 'horizon.js', 'globe.js', 'partB.js', 'flow.js', 'live.js', 'spot.js', 'partC.js'])
html = (html.replace('/*DATA*/', json.dumps(D, separators=(',', ':')))
            .replace('/*TL*/', open('timelapse.json').read())
            .replace('/*LAND_URL*/', land_url)
            .replace('/*WORLD110*/', open(W + 'world-atlas/land-110m.json').read()))
open('../web/vessel-viewer.html', 'w').write(html)
open('../site/index.html', 'w').write(html)  # the deployed page
print(len(html), 'bytes')
