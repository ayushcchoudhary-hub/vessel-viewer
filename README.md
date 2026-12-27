# Vessel Viewer

Stand on a shore. See the real ships out there, where they've been and where they're going.

I grew up in port cities (Singapore, Hong Kong) and always wondered which ships were on the horizon. Vessel Viewer answers that with public data: live ship broadcasts, port-call history and a port authority feed, piped into one visual page.

**Try it: https://vessels.ayushcchoudhary.com**

## The live feed ends on 31 Dec 2026

[aisstream.io](https://aisstream.io), the source of the ship positions, closes its free stream on 31 December 2026. The page does not go empty. It keeps the last ships, port calls and 24-hour replay that it recorded, and each label carries the date of that data. If live positions come again, the page shows them and the badge says LIVE.

## What it shows

- **Look out.** The real ships off four shores: East Coast Park (Singapore), the Tsim Sha Tsui promenade (Hong Kong), Southend seafront (Thames Estuary) and the Bay Ridge waterfront (New York). Each ship sits at its real bearing and distance.
- **Where it's been.** Tap a ship. A globe follows it from its last port calls to where it is now, and shows where its crew says it is going.
- **Zoom out.** A replay of the last day of traffic off that shore, and the destinations the crews broadcast.
- **Under the hood.** The data flow, and what is real data, what is inferred and what is drawn.

## Pipeline

```
aisstream.io (websocket) --> Supabase Edge Function (every minute, pg_cron)
                                     |
                                     v
                     Postgres: positions, vessels, sightings, runs
                                     |
          Global Fishing Watch API --+--> pipeline/*.py (clean, join, route) --> web/src/ (built into web/vessel-viewer.html)
          HK Marine Department XML --+
```

| Step | What | Where |
|---|---|---|
| Ingest | Live AIS positions and static data for 3 shore areas | `supabase/functions/ais-recorder` |
| Record | 1 position per ship per 2 min; 2 days of detail, daily sightings kept | `supabase/migrations/0001_schema.sql`, `0006_keep_two_days_of_positions.sql` |
| Clean | Crew-typed destinations matched to UN/LOCODE ports | `pipeline/build_real.py` |
| Model | Port calls from Global Fishing Watch; gaps routed along sea lanes (searoute) | `pipeline/gfw.py`, `pipeline/build_real.py` |
| See | Canvas horizon, d3 globe, replay map and flow diagram | `web/src/ (built into web/vessel-viewer.html)` |

## What is real and what is drawn

Real data:
- Ship names, positions, speed, heading, length, crew-typed destination and ETA (AIS, via aisstream.io).
- Port-call history and flag (Global Fishing Watch). This runs about 3 days behind.
- Hong Kong arrivals, departures and ships in port (Marine Department open data).
- Coastlines (Natural Earth).
- Hill outlines on the horizon (elevation from Terrain Tiles on AWS Open Data, SRTM-based). Drawn 3× taller than life. Buildings are not drawn.

Limits:
- **Coverage is partial.** aisstream.io relies on volunteer shore receivers. Some ships are missed, and some send no name or size.

Drawn or inferred:
- **Ship type for cargo ships** is a best guess. AIS only says "cargo", so container ships, bulk carriers and car carriers are told apart by name.
- **Routes between ports** follow standard sea lanes. They are not the ship's actual track.
- **Silhouettes** are generic per type, scaled to each ship's length.
- **The horizon** squeezes distance so near and far ships both fit. Bearings and the order of ships are true.
- **Which ships you can see** is computed: Earth's curve from a 3 m eye height, and land in the way.

## Run it

```
cp .env.example .env   # fill in your keys
cd pipeline
python has_new_data.py # is there enough new data to build?
python extract.py      # last hour of ships from the database
python build_real.py   # join Global Fishing Watch history and routes
python board.py        # Hong Kong board
python terrain.py      # skyline from elevation tiles (once per shore)
python build4.py && python build_page.py
```

Deploy the recorder: apply `supabase/migrations/0001_schema.sql`, `0002`, `0003` and `0006`, deploy `supabase/functions/ais-recorder`, store the aisstream key in Vault, then run `supabase/cron.sql`. To keep the page fresh, apply `supabase/migrations/0004_start_workflows_from_the_database.sql` and store a GitHub token in Vault: the database then starts the build every 2 hours (`docs/RUNBOOK.md`).

## Credits

- Ship positions: [aisstream.io](https://aisstream.io)
- Port history: Powered by [Global Fishing Watch](https://globalfishingwatch.org). Non-commercial use (CC BY-NC 4.0).
- Hong Kong board: [Marine Department open data](https://data.gov.hk)
- Coastlines: [Natural Earth](https://www.naturalearthdata.com)
- Elevation: [Terrain Tiles on AWS Open Data](https://registry.opendata.aws/terrain-tiles/)
- Sea routes: [searoute](https://github.com/genthalili/searoute-py)

Built by Ayush Choudhary with Claude Code.

## Deploy

`site/index.html` is the built page with a data snapshot inside it. `site/timelapse.json` holds the 24 h replay, which the page fetches when section 3 comes near. `site/map/` holds the detailed world map, which the page fetches when the globe zooms in. Host the `site/` folder as a static site (on Vercel, set Root Directory to `site`). To change the words or the code with no database, run `python3 rebuild_from_page.py && python3 build_page.py` in `pipeline/`: the first script takes the data back out of the published page. To refresh the data, run the pipeline, then `pipeline/build_page.py`, and commit `site/index.html`, `site/timelapse.json` and `site/map/`.

## Test

```
python3 -m unittest discover tests                  # the built files
CHROME=/path/to/chrome node tests/map_browser.mjs      # the page in a real browser, needs Node 22 or later
CHROME=/path/to/chrome node tests/replay_browser.mjs   # the 24 h replay loads when section 3 comes near
CHROME=/path/to/chrome node tests/frozen_browser.mjs   # the page when the live feed stops
CHROME=/path/to/chrome node tests/page_health.mjs      # the health check of the built page
CHROME=/path/to/chrome node tests/page_health_browser.mjs   # the health check fails on a broken page
```
