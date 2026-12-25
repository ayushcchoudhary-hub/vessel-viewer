// Does a visitor see ships and a true date on each shore? Opens a page in a real browser: the address given, or the built site/ folder.
//   CHROME=google-chrome node tests/page_health.mjs                       the built page
//   CHROME=google-chrome node tests/page_health.mjs https://example.com   a live page
// ?notrack keeps this visit out of the visitor count.
import { serve, launch, report, sleep, READ } from './browser.mjs';
const { ok, end } = report(), local = process.argv[2] ? null : await serve(), url = (process.argv[2] || local.url).replace(/\/$/, '') + '/?notrack', b = await launch();
const start = () => b.page(url, { width: 390, height: 844 });
try {
  const p = await start().catch(async e => { console.log(`again in 20 s: ${e.message}`); await sleep(20000); return start(); });   // one slow answer is not an alarm
  for (const id of ['sg', 'hk', 'ldn', 'ny']) {
    await p.ev(`setCity('${id}')`); await p.ev(`LIVE['${id}']||loadLive('${id}')`); await sleep(300);
    const r = await p.ev(READ), { captured, tz } = await p.ev(`({ captured:DATA.captured, tz:TZ['${id}'] })`);
    const date = new Date(captured).toLocaleString('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    ok(r.ships >= 8 && r.drawn > 0, `${id}: ${r.ships} ships, ${r.drawn} on the horizon`);
    ok(r.name && r.stops > 0 && r.replay > 0 && r.dests > 0, `${id}: a ticket, ${r.stops} stops, ${r.replay} ships in the replay, ${r.dests} destinations`);
    ok(r.live ? r.badge.startsWith('LIVE · ') : r.badge === `DATA TO ${date}`, `${id}: the badge says "${r.badge}"${r.live ? '' : `, the data ends ${date}`}`);
  }
  ok(p.errors.length === 0, `no script error ${p.errors.join(' | ')}`);
} catch (e) { ok(false, e.message); } finally { await b.close(); if (local) local.close(); }
end();
