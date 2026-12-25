// The detailed world map loads only when the globe is zoomed in near the screen. If it fails, the small map stays.
import { serve, launch, report, sleep } from './browser.mjs';
const { ok, end } = report(), b = await launch(), SHOTS = process.env.SHOTS;
const maps = s => s.opts.hits.filter(p => p.startsWith('/map/')).length;
// Is there land in the middle of the globe? Reads the colour of the land (#D3DCE6) from the base picture.
const LAND_PIXELS = `(()=>{ const d=BASE.getContext('2d').getImageData(0,0,BASE.width,BASE.height).data; let n=0; for(let i=0;i<d.length;i+=4) if(d[i]===211&&d[i+1]===220&&d[i+2]===230) n++; return n; })()`;
const ZOOM = z => `(()=>{ d3.select(gl).interrupt('globe'); cancelAnimationFrame(playing); playing=null; animating=false; pickSeen=true; gproj.rotate([-104,-1,0]).scale(GL.W*.45*${z}); baseKey=''; drawGlobe(); return 1; })()`;
try {
  for (const v of [{ width: 390, height: 844 }, { width: 1280, height: 800 }, { width: 390, height: 844, dark: true }, { width: 1280, height: 800, dark: true }]) {
    const name = `${v.width}px ${v.dark ? 'dark' : 'light'}`, s = await serve(), p = await b.page(s.url, v);
    await sleep(1500);
    ok(maps(s) === 0, `${name}: no map request in the first load`);
    const first = p.reqs().find(r => r.url === s.url).bytes; ok(first < 550_000, `${name}: the page is ${first} bytes on the wire`);
    await p.ev('pickSeen=true'); await p.scrollTo('#globeWrap'); await sleep(300);
    await p.ev(ZOOM(1)); const before = maps(s);
    await p.ev(ZOOM(3)); ok(await p.until('!!LAND'), `${name}: at zoom 3 the detailed map arrives`);
    await p.ev(ZOOM(4)); await sleep(200); ok(maps(s) === 1, `${name}: one map request in total (${before} before zoom 3)`);
    ok(await p.ev(LAND_PIXELS) > 500, `${name}: the globe shows land`);
    ok(await p.ev('document.documentElement.scrollWidth<=innerWidth'), `${name}: no sideways scroll`);
    if (SHOTS) await p.shot(`${SHOTS}/map-${v.width}-${v.dark ? 'dark' : 'light'}.png`);
    ok(p.errors.length === 0, `${name}: no script error ${p.errors.join(' | ')}`); await p.close(); s.close();
  }
  { const s = await serve({ fail: ['/map/'] }), p = await b.page(s.url, { width: 390, height: 844 });
    await p.ev('pickSeen=true'); await p.scrollTo('#globeWrap'); await sleep(300); await p.ev(ZOOM(3)); await sleep(500);
    ok(maps(s) === 1 && await p.ev('LAND===null'), 'map blocked: one request, and no storm of retries');
    ok(await p.ev(LAND_PIXELS) > 500, 'map blocked: the globe still shows land'); ok(p.errors.length === 0, 'map blocked: no script error');
    s.opts.fail = []; await p.ev('landRetryAt=0'); await p.ev(ZOOM(3.1)); ok(await p.until('!!LAND'), 'map back: the next draw gets it'); await p.close(); s.close(); }
} finally { await b.close(); }
end();
