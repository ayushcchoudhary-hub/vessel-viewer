// The replay data loads when section 3 comes near, and the page stays correct when the data is late, stalled, mismatched or missing.
import fs from 'node:fs'; import path from 'node:path';
import { serve, launch, report, sleep } from './browser.mjs';
const { ok, end } = report(), b = await launch(), SHOTS = process.env.SHOTS;
const SITE = path.resolve(process.env.SITE || path.join(import.meta.dirname, '../site'));
const asked = s => s.opts.hits.filter(p => p === '/timelapse.json').length, text = (p, id) => p.ev(`document.getElementById('${id}').textContent`);
const PHONE = { width: 390, height: 844 }, DESK = { width: 1280, height: 800 };
const only = process.argv[2];   // optional: views, trouble, shift, mixed, timeout or tour
try {
  if (!only || only === 'views') for (const v of [PHONE, DESK, { ...PHONE, dark: true }, { ...DESK, dark: true }]) {
    const name = `${v.width}px ${v.dark ? 'dark' : 'light'}`, s = await serve(), p = await b.page(s.url, v);
    await sleep(1500);
    ok(asked(s) === 0, `${name}: no replay request in the first load`);
    const first = p.reqs().find(r => r.url === s.url).bytes; ok(first < 250_000, `${name}: the page is ${first} bytes on the wire`);
    ok(/\d+ hours off Singapore/.test(await text(p, 'zoomSub')) && /[1-9]/.test(await text(p, 'rcpt')), `${name}: the text is complete before the data comes`);
    await p.scrollTo('#zoom'); ok(await p.until('!!TLDATA && TLS.seen'), `${name}: the replay loads near section 3`);
    const t = await p.ev('TLS.t'); await sleep(2500); ok(await p.ev('TLS.t') !== t, `${name}: the replay plays`);
    for (const c of ['hk', 'ldn', 'ny', 'sg']) { await p.ev(`setCity('${c}')`); await p.scrollTo('#zoom'); await sleep(250);
      ok(await p.ev(`tlR().ships.length===REPLAY['${c}'].ships && document.getElementById('tlBars').children.length>1`) && /^[1-9]\d* ships$/.test(await text(p, 'tlCount')), `${name}: ${c} shows ${await text(p, 'tlCount')}`); }
    ok(asked(s) === 1, `${name}: one replay request in total`);
    ok(await p.ev('document.documentElement.scrollWidth<=innerWidth'), `${name}: no sideways scroll`);
    if (SHOTS) await p.shot(`${SHOTS}/replay-${v.width}-${v.dark ? 'dark' : 'light'}.png`);
    ok(p.errors.length === 0, `${name}: no script error ${p.errors.join(' | ')}`); await p.close(); s.close();
  }
  if (!only || only === 'trouble') for (const v of [PHONE, DESK]) {
    const s = await serve({ delay: { timelapse: 2500 } }), p = await b.page(s.url, v);
    await p.scrollTo('#zoom'); await sleep(900);
    ok(await text(p, 'tlDay') === 'Loading the replay' && await p.ev(`document.getElementById('tlT').disabled`), `${v.width}px late data: the page says that it loads`);
    await p.ev(`document.getElementById('nextCity').click()`); await p.scrollTo('#zoom');
    ok(await p.until('!!TLDATA && TLS.seen'), `${v.width}px late data: the replay starts when the data comes`); await sleep(1200);
    ok(/ships$/.test(await text(p, 'tlCount')) && /Hong Kong/.test(await text(p, 'zoomSub')), `${v.width}px late data: a change of shore in between is kept`);
    ok(p.errors.length === 0, `${v.width}px late data: no script error ${p.errors.join(' | ')}`); await p.close(); s.close();

    const f = await serve({ fail: ['timelapse'] }), q = await b.page(f.url, v);
    await q.scrollTo('#zoom'); ok(await q.until('tlFailed'), `${v.width}px failed data: the page notices`); await sleep(300);
    ok(await text(q, 'tlDay') === 'The replay did not load' && await q.ev(`document.getElementById('tlPlay').getAttribute('aria-label')`) === 'Load the replay again', `${v.width}px failed data: it says so, and offers to try again`);
    ok((await text(q, 'destList')).length > 20, `${v.width}px failed data: the destinations still show`);
    if (SHOTS) await q.shot(`${SHOTS}/replay-failed-${v.width}.png`);
    await q.ev(`setCity('ny')`); f.opts.fail = []; await q.scrollTo('#zoom'); await q.ev(`document.getElementById('tlPlay').click()`);
    ok(await q.until('!!TLDATA && TLS.seen && TLS.playing'), `${v.width}px failed data: the button loads and plays the replay`);
    ok(q.errors.length === 0, `${v.width}px failed data: no script error ${q.errors.join(' | ')}`); await q.close(); f.close();
  }
  if (!only || only === 'tour') {
    const s = await serve({ delay: { timelapse: 800 } }), p = await b.page(s.url + '#film', DESK);
    ok(await p.until(`/hours of/.test(capEl.textContent)`, 45000), 'film tour: it reaches the replay step'); await sleep(3000);
    ok(await p.ev('!!TLDATA && TLS.t>tlR().k0') && /ships$/.test(await text(p, 'tlCount')), 'film tour: the replay plays');
    ok(await p.until('!touring', 20000), 'film tour: it ends'); ok(p.errors.length === 0, `film tour: no script error ${p.errors.join(' | ')}`); await p.close(); s.close();
    const r = await serve(), q = await b.page(r.url, { ...PHONE, reduced: true }); await q.scrollTo('#zoom'); ok(await q.until('!!TLDATA'), 'reduced motion: the replay loads'); await sleep(500);
    ok(await q.ev('!TLS.playing') && /ships$/.test(await text(q, 'tlCount')) && q.errors.length === 0, 'reduced motion: a still picture with a count'); await q.close(); r.close();
  }
  if (!only || only === 'shift') {
    const s = await serve({ delay: { timelapse: 600 } }), p = await b.page(s.url, PHONE);
    await p.scrollTo('#zoom'); await sleep(150);
    const before = await p.ev(`document.querySelector('.dest').getBoundingClientRect().top - document.getElementById('zoom').getBoundingClientRect().top`);
    ok(await p.until('!!TLDATA && TLS.seen'), '390px shift: the replay loads'); await sleep(300);
    const after = await p.ev(`document.querySelector('.dest').getBoundingClientRect().top - document.getElementById('zoom').getBoundingClientRect().top`);
    ok(Math.abs(after - before) < 1, `390px shift: destinations stay put (${(after - before).toFixed(1)} px shift)`);
    ok(p.errors.length === 0, `390px shift: no script error ${p.errors.join(' | ')}`); await p.close(); s.close();
  }
  if (!only || only === 'mixed') {
    const baseHtml = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
    const baseTl = JSON.parse(fs.readFileSync(path.join(SITE, 'timelapse.json'), 'utf8'));
    const baseTotal = Object.values(baseTl.areas).reduce((a, v) => a + v.length, 0);
    const shiftTl = (deltaDays, deltaShips) => {
      const tl = structuredClone(baseTl);
      const shiftIso = iso => new Date(Date.parse(iso) + deltaDays * 864e5).toISOString();
      tl.meta.start = shiftIso(tl.meta.start); tl.meta.end = shiftIso(tl.meta.end);
      if (deltaShips > 0) for (let i = 0; i < deltaShips; i++) { const copy = structuredClone(tl.areas.sg[i]); copy[0] += 900000 + i; tl.areas.sg.push(copy); }
      else if (deltaShips < 0) tl.areas.sg.splice(tl.areas.sg.length + deltaShips, -deltaShips);
      return tl;
    };
    const newerTl = shiftTl(1, 3), olderTl = shiftTl(-1, -3);
    const fmtSpan = (tl, cid = 'sg') => {
      const ships = tl.areas[cid], b = tl.meta.bucket * 1000, t0 = Date.parse(tl.meta.start);
      const k0 = Math.min(...ships.map(s => s[4][0])), k1 = Math.max(...ships.map(s => s[4][s[4].length - 3]));
      const d = k => new Date(t0 + k * b), tz = 'Asia/Singapore';
      const day = x => d(x).toLocaleString('en-GB', { timeZone: tz, day: 'numeric' });
      const full = x => d(x).toLocaleString('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric' });
      return `${day(k0)} to ${full(k1)}`;
    };
    // Old page with newer timelapse.json
    const s1 = await serve({ override: { '/timelapse.json': JSON.stringify(newerTl) } }), p1 = await b.page(s1.url, DESK);
    ok((await text(p1, 'rcpt')).includes(baseTotal.toLocaleString()), `mixed old+new: footer starts at ${baseTotal.toLocaleString()}`);
    await p1.scrollTo('#zoom'); ok(await p1.until('!!TLDATA && TLS.seen'), 'mixed old+new: newer replay loads'); await sleep(200);
    ok((await text(p1, 'rcpt')).includes((baseTotal + 3).toLocaleString()), `mixed old+new: footer updates to ${(baseTotal + 3).toLocaleString()}`);
    ok((await text(p1, 'zoomSub')).includes(fmtSpan(newerTl)) && (await text(p1, 'tlDay')).includes('23 Dec'), `mixed old+new: replay date updates to ${fmtSpan(newerTl)}`);
    ok(p1.errors.length === 0, `mixed old+new: no script error ${p1.errors.join(' | ')}`); await p1.close(); s1.close();

    // New page (newer REPLAY summary) with older timelapse.json
    const newReplayHtml = baseHtml.replace(/const REPLAY = (\{.*?\});/, (_, raw) => {
      const r = JSON.parse(raw);
      r.sg.ships += 3;
      for (const v of Object.values(r)) {
        v.start = new Date(Date.parse(v.start) + 864e5).toISOString();
        v.end = new Date(Date.parse(v.end) + 864e5).toISOString();
      }
      return `const REPLAY = ${JSON.stringify(r)};`;
    });
    const s2 = await serve({ override: { '/': newReplayHtml, '/timelapse.json': JSON.stringify(olderTl) } }), p2 = await b.page(s2.url, DESK);
    ok((await text(p2, 'rcpt')).includes((baseTotal + 3).toLocaleString()), `mixed new+old: footer starts at ${(baseTotal + 3).toLocaleString()}`);
    await p2.scrollTo('#zoom'); ok(await p2.until('!!TLDATA && TLS.seen'), 'mixed new+old: older replay loads'); await sleep(200);
    ok((await text(p2, 'rcpt')).includes((baseTotal - 3).toLocaleString()), `mixed new+old: footer updates to ${(baseTotal - 3).toLocaleString()}`);
    ok((await text(p2, 'zoomSub')).includes(fmtSpan(olderTl)) && (await text(p2, 'tlDay')).includes('21 Dec'), `mixed new+old: replay date updates to ${fmtSpan(olderTl)}`);
    ok(p2.errors.length === 0, `mixed new+old: no script error ${p2.errors.join(' | ')}`); await p2.close(); s2.close();
  }
  if (!only || only === 'timeout') {
    const s = await serve({ delay: { timelapse: 5000 } }), p = await b.page(s.url, PHONE);
    const hasTimeout = await p.ev(`typeof TL_TIMEOUT_MS === 'number' && TL_TIMEOUT_MS > 0`);
    ok(hasTimeout, 'timeout: replay download has a timeout');
    if (hasTimeout) await p.ev(`TL_TIMEOUT_MS = 600`);
    await p.scrollTo('#zoom');
    ok(await p.until('tlFailed', 2500), 'timeout: stalled request ends in failed state'); await sleep(200);
    ok(await text(p, 'tlDay') === 'The replay did not load' && await p.ev(`document.getElementById('tlPlay').getAttribute('aria-label')`) === 'Load the replay again', 'timeout: shows failure message and retry button');
    s.opts.delay = {}; if (hasTimeout) await p.ev(`TL_TIMEOUT_MS = 20000`);
    await p.ev(`document.getElementById('tlPlay').click()`);
    ok(await p.until('!!TLDATA && TLS.seen && TLS.playing', 5000), 'timeout: retry button loads and plays the replay');
    ok(p.errors.length === 0, `timeout: no script error ${p.errors.join(' | ')}`); await p.close(); s.close();
  }
} finally { await b.close(); }
end();
