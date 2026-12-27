"""health.py is quiet for a frozen page, and fails when a visitor would see no ships. No network: urlopen is replaced."""
import contextlib, datetime as dt, io, json, os, re, sys, unittest, urllib.error, urllib.request
from unittest import mock
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); sys.path.insert(0, os.path.join(ROOT, 'pipeline'))
HTML = open(os.path.join(ROOT, 'site/index.html'), encoding='utf-8').read()
DATA = re.search(r'const DATA = (.*);\nconst (?:TLDATA|REPLAY) = ', HTML).group(1)
REPLAY = open(os.path.join(ROOT, 'site/timelapse.json'), encoding='utf-8').read()
NOW = dt.datetime.now(dt.timezone.utc)
STOPPED = {'db_mb': 80, 'positions': 0, 'runs_24h': 0, 'errors_24h': 0, 'cron_active': 1}


def health(change=None, live=None, db=None, expect='()'):
    """Run the script. change(data, replay) edits the page. live: {area: answer or Exception}. Returns (exit code, output)."""
    data, replay = json.loads(DATA), json.loads(REPLAY)
    if change: change(data, replay)
    html = HTML.replace(DATA, json.dumps(data))
    def urlopen(r, timeout=None):
        url = r.full_url
        if 'db_health' in url: body = json.dumps({**STOPPED, **(db or {})})
        elif 'area=' in url:
            body = (live or {}).get(url.split('area=')[1], {'at': None, 'ships': []})
            if isinstance(body, Exception): raise body
            body = json.dumps(body)
        elif url.endswith('/timelapse.json'): body = json.dumps(replay)
        else: body = html
        return io.BytesIO(body.encode())
    code = open(os.path.join(ROOT, 'pipeline/health.py'), encoding='utf-8').read().replace('EXPECT_LIVE = ()', f'EXPECT_LIVE = {expect}')
    out = io.StringIO()
    with mock.patch.object(urllib.request, 'urlopen', urlopen), contextlib.redirect_stdout(out):
        try: exec(compile(code, 'health.py', 'exec'), {'__name__': '__main__'}); exit_code = 0
        except SystemExit as e: exit_code = e.code
    return exit_code, out.getvalue()


def answer(n, minutes=1): return {'at': (NOW - dt.timedelta(minutes=minutes)).isoformat(), 'ships': [{}] * n}


class Health(unittest.TestCase):
    def says(self, result, code, text): self.assertEqual(result[0], code, result[1]); self.assertIn(text, result[1])

    def test_a_frozen_page_with_the_recorder_off_is_healthy(self): self.says(health(), 0, 'sg: frozen, data to')
    def test_no_ships_and_no_fallback_on_one_shore_fails(self): self.says(health(lambda d, r: d['cities']['hk'].update(ships=[])), 1, 'hk: no live ships, and only 0 ships')
    def test_a_missing_shore_fails(self): self.says(health(lambda d, r: d['cities'].pop('ny')), 1, 'ny: no live ships, and only 0 ships')
    def test_an_empty_replay_fails(self): self.says(health(lambda d, r: r['areas'].update(ldn=[])), 1, 'ldn: the replay is empty')
    def test_a_live_api_that_breaks_fails(self): self.says(health(live={'sg': urllib.error.HTTPError('u', 502, 'bad', {}, None)}), 1, 'live sg: HTTPError')
    def test_a_database_near_its_limit_fails(self): self.says(health(db={'db_mb': 400}), 1, 'database is 400 MB')
    def test_a_live_shore_is_healthy(self): self.says(health(live={'sg': answer(30)}, expect="('sg',)", db={'runs_24h': 1440}, change=lambda d, r: d.update(captured=NOW.isoformat())), 0, 'sg: live, 30 ships')
    def test_a_shore_that_must_be_live_and_is_not_fails(self): self.says(health(expect="('sg',)"), 1, 'live sg: no ships')


if __name__ == '__main__':
    unittest.main()
