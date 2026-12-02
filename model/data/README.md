# Replacing the sample data with real pilot data

`sampaimana/sample_data.py` makes up everything. To switch to the pilot area, write a loader
that returns the same table and the same constants, then change `IS_SAMPLE` to `False` (the
app's "sample data" banner and the backtest warning follow that flag).

## What to collect (PRD "Data needs for the demo")

| Item | Minimum | Better |
|---|---|---|
| Past floods in the pilot area | 2 | 5 or more |
| Streets with known depth per flood | 10 | 30 or more |
| River readings per flood night | hourly, one gauge | every 15 min plus an upstream gauge |

## Files to prepare

**`gauge_readings.csv`** (from JPS; ask for history if it isn't online)
`flood_id, time (ISO), river_m, upstream_m, rain_mm_last_hour`

**`spots.csv`** (one row per street or spot)
`id, name, lat, lon, chainage_km (distance downstream from the gauge), dist_river_m, threshold_m`
`threshold_m` is the gauge level at which water first reaches that street. Read it from past
floods, for example the gauge level at the time residents say water reached the road.

**`depth_observations.csv`** (residents, wall marks, news photos)
`flood_id, spot_id, time (ISO, best estimate), depth_cm, source, note`
Peak depth with an approximate time is enough. A few timed observations on the way up
(for example "ankle at 9 pm, knee by 1 am") let the model learn arrival times as well.

**`relief_centres.csv`**
`name, lat, lon`

## Turning observations into the training table

`load_floods()` must return one row per (flood, spot, issue hour) with:

- features: `river_m, rise_3h, upstream_m, rain24_mm, rel_river_m, rel_upstream_m, dist_river_m, chainage_km`
- targets: `depth_now` (depth at that hour), `peak_12h` (highest depth in the next 12 h),
  `arrival_h` (hours until depth first reaches 10 cm, NaN if it doesn't within 12 h)

With only peaks and a few times, build each street's depth curve over time by interpolating
between the observations, and say so in the pitch. The confidence bands will be wide, and that
is the honest result.
