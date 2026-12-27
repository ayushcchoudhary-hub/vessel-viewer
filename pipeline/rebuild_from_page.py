"""Take the data back out of the published page, so that build_page.py can build it again with no database.

The page is the only copy of its last picture (ships, port calls, routes, replay). To change the page's words or code:
    cd pipeline && python3 rebuild_from_page.py && python3 build_page.py
Writes data4.json, timelapse.json, and the two world maps if they are not there yet.
"""
import json, os, re
PAGE = '../site/index.html'
REPLAY_FILE = '../site/timelapse.json'
PARTS = re.compile(r"const DATA = (.*?);\nconst (TLDATA|REPLAY) = (.*?);[^\n]*\nconst LAND_URL = '([^']+)';[^\n]*\nconst WORLD110 = (.*?);\nconst LAND110 ", re.S)


def parts(html):
    """The page's data, as text: DATA, TLDATA (or None when the replay is in site/timelapse.json), the detailed map URL, the small map."""
    m = PARTS.search(html)
    if not m: raise SystemExit('The page does not hold its data in the form that this script knows. Nothing was written.')
    data, kind, second, land_url, world110 = m.groups()
    json.loads(data); json.loads(second)
    return data, (second if kind == 'TLDATA' else None), land_url, world110


if __name__ == '__main__':
    data, replay, land_url, world110 = parts(open(PAGE, encoding='utf-8').read())
    if replay is None:
        replay = open(REPLAY_FILE, encoding='utf-8').read()
        json.loads(replay)
    open('data4.json', 'w', encoding='utf-8').write(data)
    open('timelapse.json', 'w', encoding='utf-8').write(replay)
    atlas = os.path.join(os.environ.get('NODE_MODULES', 'node_modules/'), 'world-atlas'); os.makedirs(atlas, exist_ok=True)
    for name, text in (('land-50m.json', open('../site' + land_url).read()), ('land-110m.json', world110)):
        if not os.path.exists(f'{atlas}/{name}'): open(f'{atlas}/{name}', 'w').write(text)
    print('captured', json.loads(data)['captured'])
