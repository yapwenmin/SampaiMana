"""Write the app's replay file: one flood night, forecast hour by hour, by a model that never saw it.

Run after backtest.py:  .venv/Scripts/python export.py [flood_id]
Writes app/public/data/replay.json.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta
from pathlib import Path

from sampaimana import bands
from sampaimana import sample_data as sd
from sampaimana.model import STEP_CM, RangeModel
from backtest import fit_on_inner_folds

ROOT = Path(__file__).parent
OUT = ROOT.parent / "app" / "public" / "data" / "replay.json"
REPLAY_FLOOD = "f2024"


def official_level(river_m: float) -> str:
    lv = sd.GAUGE["levels"]
    if river_m >= lv["bahaya"]:
        return "bahaya"
    if river_m >= lv["amaran"]:
        return "amaran"
    if river_m >= lv["waspada"]:
        return "waspada"
    return "normal"


def main(flood_id: str = REPLAY_FLOOD):
    df = sd.load_floods()
    flood = next(f for f in sd.FLOODS if f["id"] == flood_id)
    train_ids = [f["id"] for f in sd.FLOODS if f["id"] != flood_id]
    train, test = df[df.flood.isin(train_ids)], df[df.flood == flood_id]
    spots = {s["id"]: s for s in sd.SPOTS}

    learned = fit_on_inner_folds(df, train_ids, spots)
    model = RangeModel().fit(train)
    model.band_margin_cm = learned["band_margin_cm"]
    pred = model.predict(test)
    weights = {k: learned[k] for k in ("length_km", "prior_k")}
    joined = test.join(pred)

    start = datetime.fromisoformat(flood["start"])
    steps = []
    for t, rows in joined.groupby("t"):
        first = rows.iloc[0]
        steps.append(
            {
                "t": int(t),
                "time": (start + timedelta(hours=int(t))).isoformat(timespec="minutes"),
                "river_m": round(float(first.river_m), 2),
                "upstream_m": round(float(first.upstream_m), 2),
                "rain24_mm": round(float(first.rain24_mm)),
                "official": official_level(first.river_m),
                "spots": {
                    r.spot: {
                        "lo": round(r.depth_lo),
                        "mid": round(r.depth_mid),
                        "hi": round(r.depth_hi),
                        "arr_lo": round(r.arr_lo, 1),
                        "arr_mid": round(r.arr_mid, 1),
                        "arr_hi": round(r.arr_hi, 1),
                        "now": round(r.now_mid),
                        "conf": r.confidence,
                        "actual_peak": round(r.peak_12h),
                    }
                    for r in rows.itertuples()
                },
            }
        )

    backtest_file = ROOT / "results" / "backtest.json"
    backtest = json.loads(backtest_file.read_text())["summary"] if backtest_file.exists() else None

    data = {
        "meta": {
            "is_sample_data": sd.IS_SAMPLE,
            "flood": {"id": flood["id"], "name": flood["name"]},
            "gauge": sd.GAUGE,
            "bands": bands.as_json(),
            "waist_cm": bands.WAIST_CM,
            "arrival_cm": bands.ARRIVAL_CM,
            "step_cm": STEP_CM,
            "horizon_h": sd.HORIZON_H,
            "neighbour": {**weights, "window_h": 3},
            "spots": sd.SPOTS,
            "river_line": sd.RIVER_LINE,
            "relief_centres": sd.RELIEF_CENTRES,
            "backtest": backtest,
        },
        "steps": steps,
        "night_reports": sd.simulate_reports(df, flood_id),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":")))
    print(f"Wrote {OUT} ({OUT.stat().st_size // 1024} KB, {len(steps)} hours, learned {learned})")


if __name__ == "__main__":
    main(*sys.argv[1:])
