"""The detailed world map is its own file, and the build publishes it with the page."""
import json, os, re, unittest
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
read = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read()


class Map(unittest.TestCase):
    def test_map_is_not_in_the_page(self):
        self.assertNotIn('const WORLD =', read('site/index.html'))

    def test_page_names_a_map_file_that_exists(self):
        url = re.search(r"const LAND_URL = '/([^']+)'", read('site/index.html')).group(1)
        self.assertIn('land', json.loads(read('site/' + url))['objects'])

    def test_build_commits_the_map_folder(self):
        add = next(l for l in read('.github/workflows/build.yml').splitlines() if 'git add' in l)
        self.assertIn('site/map', add)

    def test_map_has_a_long_cache(self):
        rule = [h for h in json.loads(read('site/vercel.json'))['headers'] if h['source'] == '/map/(.*)']
        self.assertIn('immutable', rule[0]['headers'][0]['value'])


if __name__ == '__main__':
    unittest.main()
