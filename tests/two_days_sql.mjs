// Runs the clean-up of 0002 (live) and of 0006 on the same rows in a real Postgres (PGlite, in memory). Both must leave the same rows.
// npm install --no-save @electric-sql/pglite && node tests/two_days_sql.mjs
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict'; import { PGlite } from '@electric-sql/pglite';
const DIR = path.join(import.meta.dirname, '../supabase/migrations'), read = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const file = n => fs.readdirSync(DIR).find(f => f.startsWith(n));
async function run(files) {
  const db = new PGlite();
  // What Supabase gives and PGlite does not: the roles and the vault. The two extensions are not needed here.
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema vault; create view vault.decrypted_secrets as select ''::text as name, ''::text as decrypted_secret;`);
  for (const n of files) await db.exec(read(file(n)).replace(/^create extension.*$/gm, ''));
  // Fixed times, so that both runs get the same rows: one position per hour for 12 days, for 3 ships, and old and new runs.
  await db.exec(`insert into positions (mmsi, ts, area, lat, lon) select m, date_trunc('hour', now()) + interval '30 minutes' - h * interval '1 hour', 'sg', 1, 103 from generate_series(1, 12 * 24) h, generate_series(1, 3) m;
    insert into runs (started) select now() - d * interval '1 day' - interval '1 hour' from generate_series(0, 9) d;
    select rollup_and_trim();`);
  const rows = async q => (await db.query(q)).rows;
  return { positions: await rows('select mmsi, ts from positions order by 1, 2'), sightings: await rows('select * from sightings order by 1, 2, 3'), runs: (await rows('select count(*)::int n from runs'))[0].n,
    open: (await rows(`select has_function_privilege('anon', 'public.rollup_and_trim()', 'execute') as x`))[0].x, days: (await rows('select extract(epoch from now() - min(ts)) / 86400 as d from positions'))[0].d };
}
assert.ok(file('0006'), 'the migration exists');
const live = await run(['0001', '0002', '0003']), next = await run(['0001', '0002', '0003', '0006']);
assert.ok(live.positions.length > 0 && Number(live.days) <= 2, 'today: 2 days stay, not 10');
const oldest = Number(live.days); delete live.days; delete next.days;   // the clock moves between the two runs
assert.deepEqual(next, live, '0006 leaves the same positions, sightings, runs and rights');
assert.equal(next.open, false, 'the public key cannot call it');
console.log(`all passed: ${live.positions.length} of 864 positions stay with 0002 and with 0006, the oldest is ${oldest.toFixed(2)} days old, ${live.sightings.length} daily rows, ${live.runs} runs`);
