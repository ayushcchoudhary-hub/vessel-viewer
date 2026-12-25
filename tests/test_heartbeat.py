"""The heartbeat commits one date when the repo is quiet for 45 days, and does nothing before that."""
import os, subprocess, tempfile, time, unittest
SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pipeline', 'heartbeat.sh')


class Heartbeat(unittest.TestCase):
    def commits_on_the_remote(self, days):
        with tempfile.TemporaryDirectory() as tmp:
            repo, remote = os.path.join(tmp, 'repo'), os.path.join(tmp, 'remote'); os.makedirs(os.path.join(repo, 'docs')); when = f'{int(time.time()) - days * 86400} +0000'
            run = lambda *a, **e: subprocess.run(a, cwd=repo, check=True, capture_output=True, text=True, env={**os.environ, **e}).stdout
            subprocess.run(['git', 'init', '-q', '--bare', remote], check=True); run('git', 'init', '-q', '-b', 'main'); run('git', 'remote', 'add', 'origin', remote)
            run('git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'old', GIT_COMMITTER_DATE=when, GIT_AUTHOR_DATE=when)
            run('git', 'push', '-q', '-u', 'origin', 'main'); run('bash', SCRIPT)
            return int(run('git', 'rev-list', '--count', 'origin/main')), run('git', 'show', '--name-only', '--format=', 'origin/main').split()

    def test_44_days_does_nothing(self): self.assertEqual(self.commits_on_the_remote(44)[0], 1)
    def test_46_days_makes_one_commit(self): self.assertEqual(self.commits_on_the_remote(46), (2, ['docs/heartbeat.txt']))


if __name__ == '__main__':
    unittest.main()
