// A small browser driver for the page tests: a static server for site/ (Brotli, like the host) and Chrome over its debug port.
// No packages. Needs Node 22 or later, and CHROME = the path of a Chrome or chrome-headless-shell program.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import zlib from 'node:zlib'; import { spawn } from 'node:child_process';
const SITE = path.resolve(process.env.SITE || path.join(import.meta.dirname, '../site'));
const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// opts.fail: a list of path parts that answer 500. opts.delay: { part: ms }. Both can change while the server runs.
export function serve(opts = {}) {
  opts.hits = [];
  const zipped = new Map();
  const srv = http.createServer(async (q, s) => {
    const p = new URL(q.url, 'http://x').pathname; opts.hits.push(p);
    for (const [part, ms] of Object.entries(opts.delay || {})) if (p.includes(part)) await sleep(ms);
    if (s.destroyed) return;
    if ((opts.fail || []).some(f => p.includes(f))) { s.writeHead(500); return s.end(); }
    if (opts.override && Object.prototype.hasOwnProperty.call(opts.override, p)) {
      const body = opts.override[p];
      s.writeHead(200, { 'content-type': MIME[path.extname(p === '/' ? 'index.html' : p)] || 'application/octet-stream' });
      return s.end(body);
    }
    if (p.startsWith('/api/live')) { s.writeHead(200, { 'content-type': 'application/json' }); return s.end(JSON.stringify(opts.live || { at: null, ships: [] })); }
    const f = path.join(SITE, p === '/' ? 'index.html' : p);
    if (!f.startsWith(SITE + path.sep) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
    if (!zipped.has(f)) zipped.set(f, zlib.brotliCompressSync(fs.readFileSync(f), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }));
    s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'content-encoding': 'br' }); s.end(zipped.get(f));
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${srv.address().port}/`, close: () => srv.close(), opts })));
}

export async function launch() {
  if (!process.env.CHROME) { console.error('Set CHROME to the path of a Chrome program.'); process.exit(2); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vv-chrome-'));
  const proc = spawn(process.env.CHROME, ['--headless', '--remote-debugging-port=0', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((r, j) => { let b = ''; proc.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) r(m[0]); }); proc.on('exit', () => j(new Error('Chrome did not start: ' + b))); });
  const gone = new Promise(r => proc.on('exit', r)), sock = new WebSocket(ws); await new Promise(r => sock.onopen = r);
  let id = 0; const wait = new Map(), subs = new Set();
  sock.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.j(new Error(m.error.message)) : w.r(m.result); } else subs.forEach(f => f(m)); };
  const send = (method, params = {}, sessionId) => new Promise((r, j) => { wait.set(++id, { r, j }); sock.send(JSON.stringify({ id, method, params, sessionId })); });
  // One page. o: width, height, dark, reduced, now (the date that the page's clock starts at)
  const page = async (url, o = {}) => {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId), errors = [], reqs = new Map();
    subs.add(m => { if (m.sessionId !== sessionId) return; const p = m.params;
      if (m.method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
      if (m.method === 'Network.requestWillBeSent') reqs.set(p.requestId, { url: p.request.url, bytes: 0 });
      if (m.method === 'Network.loadingFinished' && reqs.has(p.requestId)) reqs.get(p.requestId).bytes = p.encodedDataLength; });
    await s('Page.enable'); await s('Runtime.enable'); await s('Network.enable');
    await s('Emulation.setDeviceMetricsOverride', { width: o.width || 1280, height: o.height || 800, deviceScaleFactor: 1, mobile: (o.width || 1280) < 700 });
    await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: o.dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: o.reduced ? 'reduce' : 'no-preference' }] });
    if (o.now) await s('Page.addScriptToEvaluateOnNewDocument', { source: `{ const D=Date, skew=D.parse('${o.now}')-D.now(); Date=class extends D{ constructor(...a){ a.length?super(...a):super(D.now()+skew); } static now(){ return D.now()+skew; } }; }` });
    const ev = async x => { const r = await s('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const until = async (x, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(x)) return true; await sleep(100); } return false; };
    await s('Page.navigate', { url });
    if (!await until(`document.readyState==='complete' && typeof setCity==='function'`, 30000)) throw new Error('the page did not start: ' + errors.join(' | '));
    return { ev, until, errors, reqs: () => [...reqs.values()], scrollTo: sel => ev(`document.documentElement.style.scrollBehavior='auto'; document.querySelector('${sel}').scrollIntoView(); 1`),
      shot: async f => fs.writeFileSync(f, Buffer.from((await s('Page.captureScreenshot', { format: 'png' })).data, 'base64')), close: () => send('Target.disposeBrowserContext', { browserContextId }) };
  };
  return { page, close: async () => { send('Browser.close').catch(() => {}); await gone; fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } };
}
// What a visitor sees on the current shore, for page.ev().
export const READ = `(async()=>{ const t=id=>document.getElementById(id).textContent; if(typeof loadReplay==='function'){ loadReplay(); if(tlReq) await tlReq.catch(()=>{}); } TLS.t=tlR().k0+3; tlFit(); tlDraw(); return { live:!!LIVE[state.city], ships:DATA.cities[state.city].ships.length, drawn:HL.length,
  name:document.querySelector('.t-name')?.textContent, ticket:t('ticket'), stops:document.querySelectorAll('#steps li').length, seen:document.querySelector('#steps li.now')?.textContent, jdate:t('jdate'), replay:parseInt(t('tlCount')), dests:document.querySelectorAll('#destList li').length,
  badge:t('liveBadge'), notice:t('asOf'), look:t('lookSub'), stats:t('nowStats'), zoom:t('zoomSub'), words:document.querySelector('main').innerText, wide:document.documentElement.scrollWidth>innerWidth }; })()`;
export function report() { let bad = 0; return { ok: (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; }, end: () => { console.log(bad ? `${bad} failed` : 'all passed'); process.exitCode = bad ? 1 : 0; } }; }
