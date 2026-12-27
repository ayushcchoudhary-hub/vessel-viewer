"""The clean-up rule in the SQL and in the docs is the same: 2 days of positions."""
import glob, os, re, unittest
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
read = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read()


class TwoDays(unittest.TestCase):
    def newest_function(self):
        for f in sorted(glob.glob(os.path.join(ROOT, 'supabase/migrations/*.sql')), reverse=True):
            sql = re.sub(r'--.*', '', open(f, encoding='utf-8').read())
            if 'function public.rollup_and_trim()\n' in sql: return sql

    def test_sql_has_one_plain_rule(self):
        rules = re.findall(r'delete from positions\s+where ([^;]+);', self.newest_function())
        self.assertEqual(rules, ["ts < now() - interval '2 days'"])

    def test_docs_say_two_days(self):
        trim = next(l for l in read('docs/RUNBOOK.md').splitlines() if 'ais-rollup-nightly' in l)
        record = next(l for l in read('README.md').splitlines() if l.startswith('| Record'))
        for line in (trim, record): self.assertIn('2 days', line); self.assertNotIn('10 days', line)


if __name__ == '__main__':
    unittest.main()
