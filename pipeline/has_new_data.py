"""Is there enough new data to build a better page? build.yml runs this first, and skips the build when the answer is no.

Yes only if each shore has a position from the last 2 hours, and positions in 20 of the last 24 hours. A build with less would
replace the last good picture with a thin one, and the database no longer holds what that picture was made from.
ACCEPT_LESS=true (the box in "Run workflow") drops the rule of 20 hours. Each shore still needs a position from the last 2 hours.
"No" is not a fault: the run stays green. health.py is the alarm, because it looks at what a visitor sees.
"""
import datetime as dt, os
from concurrent.futures import ThreadPoolExecutor
AREAS, MAX_AGE_H, MIN_HOURS = ('sg', 'hk', 'ldn', 'ny'), 2, 20


def why_not(q, now, accept_less=False):
    """The reason to skip the build, or None. q(table, params) reads the database."""
    for a in AREAS:
        last = q('positions', [('select', 'ts'), ('area', 'eq.' + a), ('order', 'ts.desc'), ('limit', 1)])
        if not last: return f'{a} has no positions'
        if now - dt.datetime.fromisoformat(last[0]['ts']) > dt.timedelta(hours=MAX_AGE_H): return f"{a} has no position after {last[0]['ts'][:16]} UTC"
    if accept_less: return None
    for a in AREAS:
        span = lambda h: [('ts', 'gte.' + (now - dt.timedelta(hours=h + 1)).isoformat()), ('ts', 'lt.' + (now - dt.timedelta(hours=h)).isoformat())]
        with ThreadPoolExecutor(8) as pool: hours = sum(pool.map(lambda h: bool(q('positions', [('select', 'ts'), ('area', 'eq.' + a), *span(h), ('limit', 1)])), range(24)))
        print(f'{a}: positions in {hours} of the last 24 hours')
        if hours < MIN_HOURS: return f'{a} has positions in only {hours} of the last 24 hours'
    return None


if __name__ == '__main__':
    try:
        from sb import q
        reason = why_not(q, dt.datetime.now(dt.timezone.utc), os.environ.get('ACCEPT_LESS') == 'true')
    except Exception as e:                         # a database that does not answer has no new data either. health.py reports it.
        reason = f'the database did not answer ({type(e).__name__})'
        print('::warning::' + reason)
    print('New data: building the page.' if reason is None else f'No build: {reason}. The page stays as it is.')
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as f: f.write(f"go={'true' if reason is None else 'false'}\n")
