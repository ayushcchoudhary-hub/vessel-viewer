// The replay data loads when section 3 comes near, and the page stays correct when the data is late, missing or newer than the page.
import { serve, launch, report, sleep } from './browser.mjs';
const { ok, end } = report(), b = await launch(), SHOTS = process.env.SHOTS;
const asked = s => s.opts.hits.filter(p => p === '/timelapse.json').length, text = (p, id) => p.ev(`document.getElementById('${id}').textContent`);
const PHONE = { width: 390, height: 844 }, DESK = { width: 1280, height: 800 };
const only = process.argv[2];   // optional: views, trouble or tour
try {
  if (!only || only === 'views') for (const v of [PHONE, DESK, { ...PHONE, dark: true }, { ...DESK, dark: true }]) {
    const name = `${v.width}px ${v.dark ? 'dark' : 'light'}`, s = await serve(), p = await b.page(s.url, v);
    await sleep(1500);
    ok(asked(s) === 0, `${name}: no replay request in the first load`);
    const first = p.reqs().find(r => r.url === s.url).bytes; ok(first < 250_000, `${name}: the page is ${first} bytes on the wire`);
    ok(/The last \d+ hours off Singapore/.test(await text(p, 'zoomSub')) && /[1-9]/.test(await text(p, 'rcpt')), `${name}: the text is complete before the data comes`);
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
} finally { await b.close(); }
end();
