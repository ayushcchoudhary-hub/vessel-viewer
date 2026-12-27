// Does a visitor see ships and a true date on each shore, on a phone and on a wide screen? Opens a page in a real browser: the address given, or the built site/ folder.
//   CHROME=google-chrome node tests/page_health.mjs                       the built page
//   CHROME=google-chrome node tests/page_health.mjs https://example.com   a live page
// ?notrack keeps this visit out of the visitor count. tests/page_health_browser.mjs shows that this check fails on a broken page.
import { serve, launch, report, sleep, READ } from './browser.mjs';
const { ok, end } = report(), local = process.argv[2] ? null : await serve(), url = (process.argv[2] || local.url).replace(/\/$/, '') + '/?notrack', b = await launch();
// The horizon, the globe and the replay that a visitor cannot see: hidden, too small, or painted in almost no colours.
const UNSEEN = `[['hz','horizon'],['gl','globe'],['tl','replay']].filter(([id])=>{ const c=document.getElementById(id), r=c.getBoundingClientRect(); if(r.width<200||r.height<100||!c.checkVisibility({opacityProperty:true,visibilityProperty:true})) return true;
  const d=new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer), seen=new Set(); for(let i=0;i<d.length;i+=37) seen.add(d[i]); return seen.size<8; }).map(([,name])=>name).join(', ')`;
async function look(width, height) {
  const start = () => b.page(url, { width, height });
  const p = await start().catch(async e => { console.log(`again in 20 s: ${e.message}`); await sleep(20000); return start(); });   // one slow answer is not an alarm
  for (const id of ['sg', 'hk', 'ldn', 'ny']) {
    await p.ev(`setCity('${id}')`); await p.ev(`LIVE['${id}']||loadLive('${id}')`); await sleep(300);
    const r = await p.ev(READ), unseen = await p.ev(UNSEEN), { captured, tz } = await p.ev(`({ captured:DATA.captured, tz:TZ['${id}'] })`), name = `${id} ${width}px`;
    const day = { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric' }, say = o => new Date(captured).toLocaleString('en-GB', o), date = say({ ...day, hour: '2-digit', minute: '2-digit' });
    ok(r.ships >= 8 && r.drawn > 0, `${name}: ${r.ships} ships, ${r.drawn} on the horizon`);
    ok(!unseen, `${name}: ${unseen ? `a visitor cannot see the ${unseen}` : 'the horizon, the globe and the replay are in view'}`);
    ok(r.name && r.stops > 0 && r.replay > 0 && r.dests > 0, `${name}: a ticket, ${r.stops} stops, ${r.replay} ships in the replay, ${r.dests} destinations`);
    ok(r.live ? r.badge.startsWith('LIVE · ') : r.badge === `DATA TO ${date}`, `${name}: the badge says "${r.badge}"${r.live ? '' : `, the data ends ${date}`}`);
    if (r.live) continue;
    ok(r.look.includes(say(day)) && r.stats.includes(say(day)), `${name}: the intro and the count carry the date`);
    if (Date.now() - new Date(captured) > 49 * 36e5) ok(r.notice.includes('has stopped'), `${name}: the notice says that the feed has stopped`);
  }
  ok(p.errors.length === 0, `${width}px: no script error ${p.errors.join(' | ')}`); await p.close();
}
try { await Promise.all([look(390, 844), look(1280, 800)]); } catch (e) { ok(false, e.message); } finally { await b.close(); if (local) local.close(); }
end();
