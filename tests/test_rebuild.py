"""The page can be built again from its own data, with no database, and it is the page that web/src makes."""
import os, shutil, subprocess, sys, tempfile, unittest
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


class Rebuild(unittest.TestCase):
    def test_page_to_data_to_page_gives_the_same_bytes(self):
        with tempfile.TemporaryDirectory() as tmp:
            for part in ('pipeline', 'site', 'web/src'):
                shutil.copytree(os.path.join(ROOT, part), os.path.join(tmp, part), ignore=shutil.ignore_patterns('node_modules', 'cache', '*.json') if part == 'pipeline' else None)
            env = {k: v for k, v in os.environ.items() if k != 'NODE_MODULES'}
            for script in ('rebuild_from_page.py', 'build_page.py'):
                subprocess.run([sys.executable, script], cwd=os.path.join(tmp, 'pipeline'), env=env, check=True, stdout=subprocess.DEVNULL)
            old, new = (open(os.path.join(d, 'site/index.html'), 'rb').read() for d in (ROOT, tmp))
            self.assertTrue(old == new, f'the page has {len(old)} bytes, the page built again has {len(new)}: run rebuild_from_page.py and build_page.py')
            old_tl, new_tl = (open(os.path.join(d, 'site/timelapse.json'), 'rb').read() for d in (ROOT, tmp))
            self.assertEqual(old_tl, new_tl, 'site/timelapse.json changed on rebuild')
            self.assertEqual(sorted(os.listdir(os.path.join(ROOT, 'site/map'))), sorted(os.listdir(os.path.join(tmp, 'site/map'))))


if __name__ == '__main__':
    unittest.main()
