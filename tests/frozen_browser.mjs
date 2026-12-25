// The live ship feed stops. Each shore must still show ships, a ticket, stops, a replay and destinations, with true dates.
// The expected dates are worked out here from the data in the page, so this test also holds after the next build.
import fs from 'node:fs'; import path from 'node:path';
import { serve, launch, report, sleep } from './browser.mjs';
const { ok, end } = report(), b = await launch(), SHOTS = process.env.SHOTS;
const html = fs.readFileSync(path.join(path.resolve(process.env.SITE || path.join(import.meta.dirname, '../site')), 'index.html'), 'utf8');
const DATA = JSON.parse(html.match(/const DATA = (.*);\nconst TLDATA = /)[1]), captured = new Date(DATA.captured), H = 36e5;
const TZ = { sg: 'Asia/Singapore', hk: 'Asia/Hong_Kong', ldn: 'Europe/London', ny: 'America/New_York' };
const say = (d, id, o) => d.toLocaleString('en-GB', { timeZone: TZ[id], day: 'numeric', month: 'short', ...o });
const YEAR = { year: 'numeric' }, CLOCK = { hour: '2-digit', minute: '2-digit' };
const after = h => new Date(+captured + h * H).toISOString();
const FALSE_WORDS = /\btoday\b|\byesterday\b|\d+ days ago|last hour|last \d+ hours|\bNow\b(?! you know)|24\/7|SNAPSHOT|in a minute/;
const READ = `(()=>{ const t=id=>document.getElementById(id).textContent; TLS.t=tlR().k0+3; tlFit(); tlDraw(); return { live:!!LIVE[state.city], ships:DATA.cities[state.city].ships.length, drawn:HL.length,
  name:document.querySelector('.t-name')?.textContent, ticket:t('ticket'), stops:document.querySelectorAll('#steps li').length, seen:document.querySelector('#steps li.now')?.textContent, jdate:t('jdate'), replay:parseInt(t('tlCount')), dests:document.querySelectorAll('#destList li').length,
  badge:t('liveBadge'), notice:t('asOf'), look:t('lookSub'), stats:t('nowStats'), zoom:t('zoomSub'), words:document.querySelector('main').innerText, wide:document.documentElement.scrollWidth>innerWidth }; })()`;
const open = async (s, id, o) => { const p = await b.page(s.url + (o.query || ''), { width: 390, height: 844, ...o }); await p.ev(`setCity('${id}')`); await sleep(500); return { p, r: await p.ev(READ) }; };
// a live answer made of the ships in the page
const answer = (id, n, at) => ({ area: id, at, ships: DATA.cities[id].ships.slice(0, n).map(s => ({ mmsi: s.mmsi, name: s.name, type: s.ais_type, len: s.len, beam: s.beam, dest: s.dest_raw, lat: (s.b || s.a)[1], lon: (s.b || s.a)[0], sog: s.kn, cog: s.cog, hdg: s.hdg, nav: 1, ts: at })) });

function frozen(name, id, r) {
  ok(!r.live && r.ships >= 8 && r.drawn > 0, `${name}: ${r.ships} ships, ${r.drawn} on the horizon`);
  ok(r.name && r.stops > 0 && r.replay > 0 && r.dests > 0, `${name}: a ticket (${r.name}), ${r.stops} stops, ${r.replay} ships in the replay, ${r.dests} destinations`);
  ok(r.badge === `DATA TO ${say(captured, id, { ...YEAR, ...CLOCK })}`, `${name}: the badge says "${r.badge}"`);
  ok([r.look, r.stats].every(t => t.includes(say(captured, id, YEAR))) && r.ticket.includes(`Status on ${say(captured, id)}`) && r.seen.includes(say(captured, id)) && r.jdate.length > 3, `${name}: the intro, the count, the ticket and the stops carry the date`);
  const bad = r.words.match(FALSE_WORDS); ok(!bad, `${name}: no word that is false later${bad ? `: "${bad[0]}"` : ''}`);
}
const jobs = [];
try {
  for (const id of ['sg', 'hk', 'ldn', 'ny']) for (const v of [{ width: 390, height: 844 }, { width: 1280, height: 800 }, { width: 390, height: 844, dark: true }, { width: 1280, height: 800, dark: true }]) jobs.push(async () => {
    const name = `${id} ${v.width}px ${v.dark ? 'dark' : 'light'}`, s = await serve(), { p, r } = await open(s, id, { ...v, now: '2027-03-01T12:00:00Z' });
    frozen(name, id, r); ok(r.notice.includes('has stopped'), `${name}: the notice shows`); ok(!r.wide, `${name}: no sideways scroll`);
    if (SHOTS) { await p.ev('pickSeen=true'); for (const [part, sel] of [['1-look', '#look'], ['2-ticket', '#ticket'], ['3-globe', '#globeWrap'], ['4-replay', '#zoom'], ['5-flow', '#how'], ['6-receipt', 'footer']]) { await p.scrollTo(sel); await sleep(500); await p.shot(`${SHOTS}/${id}-${v.width}-${v.dark ? 'dark' : 'light'}-${part}.png`); } }
    ok(p.errors.length === 0, `${name}: no script error ${p.errors.join(' | ')}`); await p.close(); s.close();
  });
  jobs.push(async () => { const s = await serve({ fail: ['/api/live'] }), { p, r } = await open(s, 'sg', { now: '2027-03-01T12:00:00Z' }); frozen('live API answers 500', 'sg', r); await p.close(); s.close(); });
  jobs.push(async () => { const s = await serve(), { p, r } = await open(s, 'sg', { now: after(3) }); frozen('3 hours after the build', 'sg', r); ok(r.notice === '', '3 hours after the build: no notice yet'); await p.close(); s.close(); });
  jobs.push(async () => { const now = after(200), s = await serve({ live: answer('sg', 2, now) }), { p, r } = await open(s, 'sg', { now }); frozen('live answer with 2 ships', 'sg', r); await p.close(); s.close(); });
  jobs.push(async () => { const now = after(200), s = await serve({ live: answer('sg', 30, now) }), { p, r } = await open(s, 'sg', { now }), at = new Date(now);
    ok(r.live && r.badge === `LIVE · ${say(at, 'sg', CLOCK)} local`, `live answer with 30 ships: the badge says "${r.badge}"`);
    ok(r.stats.startsWith('30 ships') && r.stats.includes(say(at, 'sg', YEAR)), `live answer with 30 ships: the count uses the live answer ("${r.stats}")`);
    ok(r.ticket.includes(`Status on ${say(at, 'sg')}`) && r.seen.includes(say(at, 'sg')), 'live answer with 30 ships: the ticket and the stops carry the live date');
    const bad = r.words.match(FALSE_WORDS); ok(!bad, `live answer with 30 ships: no word that is false later${bad ? `: "${bad[0]}"` : ''}`); await p.close(); s.close(); });
  for (const live of [false, true]) jobs.push(async () => { const now = after(200), s = await serve({ live: live ? answer('sg', 30, now) : null }), { p } = await open(s, 'sg', { now, query: '?point' });
    await p.ev(`document.getElementById('spotBtn').click()`); const r = await p.ev(`({ cam:!!document.getElementById('spotCamGo'), demo:!!document.getElementById('spotDemoGo') })`);
    ok(r.demo && r.cam === live, `point at a ship, ${live ? 'live' : 'not live'}: the demo is there, the camera link is ${live ? '' : 'not '}there`);
    await p.ev(`document.getElementById('spotDemoGo').click()`); ok(await p.until(`SP&&SP.dets&&SP.dets.length>1`, 5000), `point at a ship, ${live ? 'live' : 'not live'}: the demo runs`); ok(p.errors.length === 0, `point at a ship: no script error ${p.errors.join(' | ')}`); await p.close(); s.close(); });
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));   // four cases at a time, in one browser
} finally { await b.close(); }
end();
