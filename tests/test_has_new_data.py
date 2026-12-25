"""The build runs only when each shore has fresh positions and about a day of them. No network."""
import datetime as dt, os, subprocess, sys, tempfile, unittest
PIPELINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pipeline')
sys.path.insert(0, PIPELINE)
NOW = dt.datetime(2027, 1, 5, 12, tzinfo=dt.timezone.utc)


def table(hours, stop=0.1):
    """A positions table: for each shore, one row each half hour, `hours` long, that ends `stop` hours ago."""
    rows = [(a, NOW - dt.timedelta(hours=stop + i / 2)) for a, h in hours.items() for i in range(int(h * 2))]
    def q(name, params):
        area = dict(params)['area'][3:]; cut = [v.split('.', 1) for k, v in params if k == 'ts']
        ts = [t for a, t in rows if a == area and all(t >= dt.datetime.fromisoformat(v) if op == 'gte' else t < dt.datetime.fromisoformat(v) for op, v in cut)]
        return [{'ts': max(ts).isoformat()}] if ts else []
    return q


def reason(*a, **k):
    from has_new_data import why_not
    return why_not(table(*a, **k), NOW)


ALL = dict.fromkeys(('sg', 'hk', 'ldn', 'ny'), 24)


class NewData(unittest.TestCase):
    def test_a_full_day_on_each_shore_builds(self): self.assertIsNone(reason(ALL))
    def test_a_gap_of_3_hours_builds(self): self.assertIsNone(reason({**ALL, 'ldn': 21}))
    def test_an_empty_table_does_not_build(self): self.assertIn('no positions', reason({}))
    def test_old_rows_do_not_build(self): self.assertIn('no position after', reason(ALL, stop=3))
    def test_3_shores_of_4_do_not_build(self): self.assertIn('ny has no positions', reason({**ALL, 'ny': 0}))
    def test_3_hours_of_data_do_not_build(self): self.assertIn('only', reason({**ALL, 'hk': 3}))

    def test_a_person_can_accept_3_hours_of_data_but_not_old_rows(self):
        from has_new_data import why_not
        self.assertIsNone(why_not(table({**ALL, 'hk': 3}), NOW, accept_less=True))
        self.assertIn('no position after', why_not(table(ALL, stop=3), NOW, accept_less=True))

    def test_the_box_in_run_workflow_reaches_this_step(self):
        step = open(os.path.join(PIPELINE, '../.github/workflows/build.yml')).read().split('id: new\n')[1].split('\n      - ')[0]
        self.assertIn('ACCEPT_LESS: ${{ inputs.accept_less }}', step)

    def test_a_database_that_does_not_answer_is_a_quiet_no(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, 'out'); env = {**os.environ, 'GITHUB_OUTPUT': out, 'SUPABASE_URL': 'not-an-address', 'SUPABASE_PUBLISHABLE_KEY': 'x'}
            run = subprocess.run([sys.executable, 'has_new_data.py'], cwd=PIPELINE, env=env, capture_output=True, text=True)
            self.assertEqual((run.returncode, open(out).read()), (0, 'go=false\n'), run.stdout + run.stderr)

    def test_each_later_step_of_the_build_waits_for_the_answer(self):
        steps = open(os.path.join(PIPELINE, '../.github/workflows/build.yml')).read().split('has_new_data.py\n')[-1].split('\n      - ')[1:]
        self.assertGreaterEqual(len(steps), 6)
        for step in steps:
            if 'heartbeat.sh' not in step: self.assertIn("if: steps.new.outputs.go == 'true'", step)


if __name__ == '__main__':
    unittest.main()
