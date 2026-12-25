// Runs migration 0005 in a real Postgres (PGlite, in memory) with a stand-in for pg_cron, then runs the job that it made.
// npm install --no-save @electric-sql/pglite && node tests/cron_history_sql.mjs
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict'; import { PGlite } from '@electric-sql/pglite';
const DIR = path.join(import.meta.dirname, '../supabase/migrations');
const db = new PGlite(), one = async q => (await db.query(q)).rows[0];
// The same columns as pg_cron 1.6. schedule() replaces a job that has the same name, as pg_cron does.
await db.exec(`create schema cron;
  create table cron.job (jobid bigint generated always as identity, jobname text unique, schedule text, command text);
  create table cron.job_run_details (jobid bigint, runid bigint generated always as identity, status text, return_message text, start_time timestamptz, end_time timestamptz);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $f$
    insert into cron.job (jobname, schedule, command) values (n, s, c) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $f$;
  insert into cron.job_run_details (jobid, status, start_time, end_time)
    select 1, 'succeeded', now() - h * interval '1 hour', now() - h * interval '1 hour' + interval '1 second' from generate_series(0, 24 * 30 - 1) h;
  insert into cron.job_run_details (jobid, status, start_time) values (1, 'running', now()), (1, 'running', now() - interval '20 days');`);
const file = fs.readdirSync(DIR).find(f => f.includes('trim_cron_history')); assert.ok(file, 'the migration exists');
const sql = fs.readFileSync(path.join(DIR, file), 'utf8'); await db.exec(sql);
assert.equal((await one('select count(*)::int n from cron.job_run_details')).n, 722, 'the migration itself deletes nothing');
await db.exec(sql); assert.equal((await one('select count(*)::int n from cron.job')).n, 1, 'a second run makes no second job');
await db.exec((await one('select command from cron.job')).command);
// 169 runs (0 to 168 hours old) and the one that is still going
const r = await one(`select count(*)::int n, count(*) filter (where start_time < now() - interval '7 days 1 minute')::int old, count(*) filter (where end_time is null)::int running from cron.job_run_details`);
assert.deepEqual(r, { n: 170, old: 0, running: 1 }, 'the last 7 days stay, and a run that is still going stays');
console.log('all passed', r);
