"""A build never replaces the published page with less. Runs check_build.py on a small git repo that holds the real page."""
import copy, datetime as dt, json, os, re, shutil, subprocess, sys, tempfile, unittest
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
HTML = open(os.path.join(ROOT, 'site/index.html'), encoding='utf-8').read()
DATA = re.search(r'const DATA = (.*);\nconst (?:TLDATA|REPLAY) = ', HTML).group(1)
REPLAY = open(os.path.join(ROOT, 'site/timelapse.json'), encoding='utf-8').read()


class CheckBuild(unittest.TestCase):
    def check(self, change, **env):
        """Publish the real page, build a new one that `change` made worse, and return (exit code, output)."""
        with tempfile.TemporaryDirectory() as tmp:
            shutil.copytree(os.path.join(ROOT, 'site'), os.path.join(tmp, 'site')); os.makedirs(os.path.join(tmp, 'pipeline'))
            for f in os.listdir(os.path.join(ROOT, 'pipeline')):
                if f.endswith('.py'): shutil.copy(os.path.join(ROOT, 'pipeline', f), os.path.join(tmp, 'pipeline'))
            git = lambda *a: subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', *a], cwd=tmp, check=True, capture_output=True)
            git('init', '-q'); git('add', 'site/index.html', 'site/timelapse.json'); git('commit', '-q', '-m', 'page')
            data, replay = json.loads(DATA), json.loads(REPLAY); data['captured'] = dt.datetime.now(dt.timezone.utc).isoformat(); change(data, replay)
            d, r = (json.dumps(x, separators=(',', ':')) for x in (data, replay))
            open(os.path.join(tmp, 'pipeline/data4.json'), 'w').write(d)
            open(os.path.join(tmp, 'site/index.html'), 'w', encoding='utf-8').write(HTML.replace(DATA, d))
            open(os.path.join(tmp, 'site/timelapse.json'), 'w', encoding='utf-8').write(r)
            run = subprocess.run([sys.executable, 'check_build.py'], cwd=os.path.join(tmp, 'pipeline'), env={**os.environ, **env}, capture_output=True, text=True)
            return run.returncode, run.stdout + run.stderr

    def test_the_same_picture_with_a_new_date_is_published(self):
        code, out = self.check(lambda d, r: None); self.assertEqual(code, 0, out)

    def test_fewer_ships_are_not_published(self):
        code, out = self.check(lambda d, r: d['cities']['sg'].update(ships=[s for s in d['cities']['sg']['ships'] if s['calls']][:20]))
        self.assertEqual(code, 1, out); self.assertIn('sg: 20 ships, the published page has', out)

    def test_a_short_replay_is_not_published(self):
        code, out = self.check(lambda d, r: r['meta'].update(n=18)); self.assertEqual(code, 1, out); self.assertIn('the replay covers 3 hours', out)

    def test_an_empty_replay_of_one_shore_is_not_published(self):
        code, out = self.check(lambda d, r: r['areas'].pop('hk')); self.assertEqual(code, 1, out); self.assertIn('hk: 0 ships in the replay', out)

    def test_a_person_can_accept_less(self):
        code, out = self.check(lambda d, r: r['meta'].update(n=18), ACCEPT_LESS='true'); self.assertEqual(code, 0, out)


if __name__ == '__main__':
    unittest.main()
