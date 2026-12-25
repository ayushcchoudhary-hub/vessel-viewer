"""The port calls that the build asks for must end today, on each day that it runs."""
import datetime as dt, os, sys, tempfile, unittest
from unittest import mock
PIPELINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pipeline')


def asked_on(day):
    """The start and end date that port_calls() sends when the clock says `day`. No network."""
    class Clock(dt.datetime):
        @classmethod
        def now(cls, tz=None): return cls(day.year, day.month, day.day, 12, tzinfo=tz)
    seen = {}
    with mock.patch.object(dt, 'datetime', Clock), mock.patch.object(gfw, 'get', lambda path, params: seen.update(params) or {'entries': []}):
        gfw.port_calls(['x'])
    return dt.date.fromisoformat(seen['start-date']), dt.date.fromisoformat(seen['end-date'])


class Dates(unittest.TestCase):
    def test_end_is_today(self):
        for day in (dt.date(2026, 12, 25), dt.date(2027, 1, 24), dt.date(2028, 2, 29)):
            self.assertEqual(asked_on(day)[1], day)

    def test_window_covers_the_75_days_that_the_page_uses(self):
        start, end = asked_on(dt.date(2027, 6, 1))
        self.assertGreater((end - start).days, 75)


os.environ.setdefault('GFW_TOKEN', 'not-a-real-token')
sys.path.insert(0, PIPELINE)
_here = os.getcwd(); os.chdir(tempfile.mkdtemp())      # gfw.py makes a cache folder where it runs
import gfw
os.chdir(_here)

if __name__ == '__main__':
    unittest.main()
