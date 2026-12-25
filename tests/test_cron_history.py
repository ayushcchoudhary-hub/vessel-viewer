"""Migration 0005 deletes only old cron run logs, and only through a nightly job."""
import glob, os, re, unittest
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


class CronHistory(unittest.TestCase):
    def test_a_nightly_job_trims_the_run_history(self):
        files = glob.glob(os.path.join(ROOT, 'supabase/migrations/*trim_cron_history.sql'))
        self.assertEqual(len(files), 1)
        sql = re.sub(r'--.*', '', open(files[0], encoding='utf-8').read())
        self.assertEqual(sql.count(';'), 1, 'one statement: the job. No delete at once')
        self.assertRegex(sql.strip(), r"^select cron\.schedule\('trim-cron-history-nightly', '\d+ \d+ \* \* \*'")
        self.assertEqual(re.findall(r'delete from (\S+)', sql), ['cron.job_run_details'])
        self.assertIn("interval '7 days'", sql)


if __name__ == '__main__':
    unittest.main()
