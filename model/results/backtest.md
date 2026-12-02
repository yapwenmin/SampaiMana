# Backtest results

> **SAMPLE DATA.** These numbers come from synthetic floods and only show that the pipeline works. Do not quote them in the pitch. Re-run on the pilot area's real floods.

Leave-one-flood-out over 7 floods, scored on hours with the gauge at or above waspada level.

| Measure | Simple rule | Model | Model + neighbour reports |
|---|---|---|---|
| Depth error (mean) | 28.5 cm | 20.1 cm | 19.0 cm |
| Body band correct | 46% | 56% | 61% |
| Real depth inside predicted band | (no band) | 83% | 82% |
| Arrival time error (mean) | 3.3 h | 0.9 h | (unchanged) |
| Above-waist recall | 64% | 76% | 81% |
| Above-waist false alarms | 12% | 9% | 8% |

## Per hidden flood

| Flood | Beyond past levels? | Rule error | Model error | + reports | Coverage | Band margin | Report weights (length km, prior) |
|---|---|---|---|---|---|---|---|
| f2014 | yes | 61.3 cm | 47.5 cm | 45.2 cm | 46% | 20 cm | 2.0, 2.0 |
| f2017 | no | 15.6 cm | 12.6 cm | 10.8 cm | 90% | 30 cm | 1.0, 2.0 |
| f2020 | no | 16.2 cm | 12.7 cm | 14.0 cm | 90% | 30 cm | 1.0, 2.0 |
| f2021 | no | 37.1 cm | 18.1 cm | 17.3 cm | 90% | 45 cm | 1.0, 2.0 |
| f2022 | no | 21.9 cm | 16.2 cm | 14.2 cm | 88% | 30 cm | 1.0, 2.0 |
| f2024 | no | 27.3 cm | 19.3 cm | 17.9 cm | 88% | 35 cm | 1.0, 4.0 |
| f2025 | no | 19.8 cm | 14.6 cm | 13.2 cm | 90% | 35 cm | 1.0, 2.0 |
