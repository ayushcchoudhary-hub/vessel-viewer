-- Keep 2 days of raw positions, and say so.
--
-- Before: rollup_and_trim() (0002) said "10 days", but it kept 2. Its size cap was
--   least((the 1,800,000th newest ts), now() - interval '2 days')
-- With fewer rows than that, the inner select gives null. Postgres least() ignores null, so the limit was
-- always "now minus 2 days". This file writes the 2 days as the rule and removes the cap that caused it.
--
-- Why 2 days and not 10: the page reads only the last 24 hours and 20 minutes. 10 days would be about 1.6 million rows,
-- and the database would pass the 350 MB alarm of the health check.
-- The daily summary (sightings) stays for good, as before. It is written before the delete.
-- Safe to run again. It deletes nothing by itself: the nightly job calls the function.
create or replace function public.rollup_and_trim()
returns void
language sql
security definer
set search_path to 'public'
as $function$
  insert into sightings as s (mmsi, area, day, first_seen, last_seen, n)
  select mmsi, area, (ts at time zone 'utc')::date, min(ts), max(ts), count(*)
  from positions where ts > now() - interval '2 days'
  group by 1,2,3
  on conflict (mmsi, area, day) do update set
    first_seen = least(s.first_seen, excluded.first_seen),
    last_seen = greatest(s.last_seen, excluded.last_seen),
    n = greatest(s.n, excluded.n);
  delete from positions where ts < now() - interval '2 days';
  delete from runs where started < now() - interval '7 days';
$function$;
-- The same lock as in 0003: only the database itself may run it.
revoke all on function public.rollup_and_trim() from public, anon, authenticated;
