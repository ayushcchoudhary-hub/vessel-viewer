// The health check must fail on a page that is broken for a visitor while its data is still good. Each case breaks a copy of site/ and runs page_health.mjs on it.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { report } from './browser.mjs';
const { ok, end } = report(), HERE = import.meta.dirname, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vv-health-'));
const html = fs.readFileSync(path.join(HERE, '../site/index.html'), 'utf8'), css = c => h => h.replace('</style>', () => c + '</style>');
const CASES = {
  'the page as it is': [0, h => h],
  'the whole page is invisible': [1, css('body{visibility:hidden}')],
  'the horizon is hidden': [1, css('#horizonPanel{display:none}')],
  'the horizon is hidden on a wide screen only': [1, css('@media(min-width:700px){#horizonPanel{display:none}}')],
  'the horizon is not painted': [1, h => h.replace('drawHorizon(c);', () => 'drawHorizon(c); HZ.c.clearRect(0,0,HZ.W,HZ.H);')],
  'the intro has no date': [1, h => h.replace("The real ships off the shore on ${fmt(when(id),DATE,TZ[id])}", () => 'The real ships off the shore today')],
  'the notice is missing': [1, h => h.replace('STALE_H = 48', () => 'STALE_H = 1e9').replace('"captured":"20', () => '"captured":"19')],
};
try {
  for (const [name, [want, change]] of Object.entries(CASES)) {
    const page = change(html); if (want && page === html) { ok(false, `${name}: the test did not change the page`); continue; }
    fs.mkdirSync(path.join(tmp, 'site'), { recursive: true }); fs.writeFileSync(path.join(tmp, 'site/index.html'), page);
    fs.copyFileSync(path.join(HERE, '../site/timelapse.json'), path.join(tmp, 'site/timelapse.json'));
    const r = spawnSync(process.execPath, [path.join(HERE, 'page_health.mjs')], { env: { ...process.env, SITE: path.join(tmp, 'site') }, encoding: 'utf8' });
    ok(r.status === want, `${name}: exit ${r.status}, ${want} expected. ${(r.stdout.match(/FAIL .*/) || [''])[0]}`);
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
end();
