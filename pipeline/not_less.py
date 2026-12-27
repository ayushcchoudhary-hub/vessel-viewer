"""Does a new page hold less than the published one? The published page is the only copy of its picture, so a build must not replace it with less.

The limits come from 45 builds between 5 and 23 December 2026. The number of ships near a shore moves a lot (Thames Estuary: 10 to 24), so that limit is loose.
The replay is steady, so that limit is tight: it stops the pages that were built just after a gap in the feed.
"""
import json
MIN_SHIPS, SHIPS, TRACKS, HOURS = 8, .4, .75, 20


def less(old, new):
    """old and new are (DATA, TLDATA). Returns one line for each thing that got worse."""
    (od, ot), (nd, nt) = old, new; bad = []
    if nd['captured'] <= od['captured']: bad.append(f"the data is not newer than the page ({nd['captured']})")
    hours = nt['meta']['n'] * nt['meta']['bucket'] / 3600
    if hours < HOURS: bad.append(f'the replay covers {hours:.0f} hours, not {HOURS}')
    for cid, o in od['cities'].items():
        n = nd['cities'].get(cid)
        if not n: bad.append(f'{cid}: missing'); continue
        calls = lambda c: sum(1 for s in c['ships'] if s.get('calls'))
        for what, a, b, limit in (('ships', len(o['ships']), len(n['ships']), SHIPS), ('ships with port calls', calls(o), calls(n), SHIPS),
                                  ('ships in the replay', len(ot['areas'].get(cid, [])), len(nt['areas'].get(cid, [])), TRACKS)):
            if b < a * limit or (what == 'ships' and b < MIN_SHIPS): bad.append(f'{cid}: {b} {what}, the published page has {a}')
    return bad


def read(html, replay=None):
    from rebuild_from_page import parts
    data, tl, _, _ = parts(html)
    if tl is None:
        if replay is None: raise ValueError('replay data is not in the page; pass replay text')
        tl = replay
    return json.loads(data), json.loads(tl)
