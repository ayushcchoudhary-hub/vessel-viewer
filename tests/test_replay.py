"""The 24 h replay is its own file, and the build publishes it with the page."""
import json, os, re, unittest
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
read = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read()


class Replay(unittest.TestCase):
    def test_replay_is_not_in_the_page(self):
        page = read('site/index.html')
        self.assertNotIn('const TLDATA =', page)
        self.assertLess(len(page), 1_200_000)

    def test_page_summary_matches_the_replay_file(self):
        summary = json.loads(re.search(r'^const REPLAY = (\{.*?\});', read('site/index.html'), re.M).group(1))
        areas = json.loads(read('site/timelapse.json'))['areas']
        self.assertEqual({k: v['ships'] for k, v in summary.items()}, {k: len(v) for k, v in areas.items()})

    def test_build_commits_the_replay_file(self):
        add = next(l for l in read('.github/workflows/build.yml').splitlines() if 'git add' in l)
        self.assertIn('site/timelapse.json', add)


if __name__ == '__main__':
    unittest.main()
