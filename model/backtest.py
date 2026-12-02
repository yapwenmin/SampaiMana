"""Leave-one-flood-out backtest: hide one flood, train on the rest, compare with what happened.

Reports four things for each hidden flood, scored only on hours when the gauge is at or above
the waspada (alert) level, since that is when residents need the answer:
  - band coverage: share of real peak depths inside the predicted low-high band
  - depth error (cm) for the model, the simple rule, and the model plus neighbour reports
  - arrival time error (hours), model vs simple rule
  - "above waist" recall and false alarms (the leave-now decision)

Run:  .venv/Scripts/python backtest.py
"""

from __future__ import annotations

import json
import time
from pathlib import Path

import numpy as np

from sampaimana import sample_data as sd
from sampaimana.bands import WAIST_CM, band_index
from sampaimana.model import RangeModel, baseline_predict, calibrate_margin
from sampaimana.neighbour import apply_reports, fit_weights

OUT = Path(__file__).parent / "results"


def fit_on_inner_folds(df, train_ids, spots):
    """Learn the band margin and the report weights on out-of-fold predictions for the
    training floods only, so the hidden flood never influences them."""
    folds = []
    for g in train_ids:
        inner_train = df[df.flood.isin([x for x in train_ids if x != g])]
        test = df[df.flood == g]
        pred = RangeModel().fit(inner_train).predict(test)
        folds.append((test, pred, sd.simulate_reports(df, g)))
    margin = calibrate_margin(folds, alert_level=sd.GAUGE["levels"]["waspada"])
    for _, pred, _ in folds:
        pred["depth_lo"] = (pred.depth_lo - margin).clip(lower=0)
        pred["depth_hi"] = pred.depth_hi + margin
    return {"band_margin_cm": margin, **fit_weights(folds, spots)}


def score(test, pred, base, shifted):
    alert = test.river_m >= sd.GAUGE["levels"]["waspada"]
    t, p, b = test[alert], pred[alert], base[alert]
    s = {k: v[alert.to_numpy()] for k, v in shifted.items()}
    truth = t.peak_12h.to_numpy()

    has_arr = t.arrival_h.notna() & (t.arrival_h > 0)
    arr_truth = t.arrival_h[has_arr].to_numpy()

    danger = truth >= WAIST_CM

    def recall(mid):
        return float((mid[danger] >= WAIST_CM).mean()) if danger.any() else None

    def false_alarm(mid):
        safe = ~danger
        return float((mid[safe] >= WAIST_CM).mean()) if safe.any() else None

    def band_hit(mid):
        return float(np.mean([band_index(a) == band_index(b) for a, b in zip(mid, truth)]))

    return {
        "samples": int(alert.sum()),
        "band_coverage": float(((truth >= p.depth_lo) & (truth <= p.depth_hi)).mean()),
        "band_coverage_with_reports": float(((truth >= s["lo"]) & (truth <= s["hi"])).mean()),
        "depth_mae_cm": {
            "simple_rule": float(np.abs(b.base_depth - truth).mean()),
            "model": float(np.abs(p.depth_mid - truth).mean()),
            "model_with_reports": float(np.abs(s["mid"] - truth).mean()),
        },
        "body_band_correct": {
            "simple_rule": band_hit(b.base_depth.to_numpy()),
            "model": band_hit(p.depth_mid.to_numpy()),
            "model_with_reports": band_hit(s["mid"]),
        },
        "arrival_mae_h": {
            "simple_rule": float(np.nanmean(np.abs(b.base_arr[has_arr].to_numpy() - arr_truth))) if has_arr.any() else None,
            "model": float(np.abs(p.arr_mid[has_arr].to_numpy() - arr_truth).mean()) if has_arr.any() else None,
        },
        "above_waist_recall": {
            "simple_rule": recall(b.base_depth.to_numpy()),
            "model": recall(p.depth_mid.to_numpy()),
            "model_with_reports": recall(s["mid"]),
        },
        "above_waist_false_alarm": {
            "simple_rule": false_alarm(b.base_depth.to_numpy()),
            "model": false_alarm(p.depth_mid.to_numpy()),
            "model_with_reports": false_alarm(s["mid"]),
        },
        "beyond_history": bool(pred.attrs.get("beyond_history", False)),
    }


def main():
    started = time.time()
    df = sd.load_floods()
    spots = {s["id"]: s for s in sd.SPOTS}
    ids = [f["id"] for f in sd.FLOODS]
    results = {}
    for f in ids:
        train_ids = [x for x in ids if x != f]
        train, test = df[df.flood.isin(train_ids)], df[df.flood == f]
        learned = fit_on_inner_folds(df, train_ids, spots)
        model = RangeModel().fit(train)
        model.band_margin_cm = learned["band_margin_cm"]
        pred = model.predict(test)
        pred.attrs["beyond_history"] = bool(test.river_m.max() > train.river_m.max())
        base = baseline_predict(train, test)
        weights = {k: learned[k] for k in ("length_km", "prior_k")}
        shifted = apply_reports(test, pred, sd.simulate_reports(df, f), spots, **weights)
        results[f] = {"learned": learned, **score(test, pred, base, shifted)}
        print(f"{f}: model {results[f]['depth_mae_cm']['model']:.1f} cm, rule {results[f]['depth_mae_cm']['simple_rule']:.1f} cm, "
              f"+reports {results[f]['depth_mae_cm']['model_with_reports']:.1f} cm, coverage {results[f]['band_coverage']:.0%}")

    def mean(path):
        vals = []
        for r in results.values():
            v = r
            for k in path:
                v = v[k]
            if v is not None:
                vals.append(v)
        return float(np.mean(vals))

    summary = {
        "is_sample_data": sd.IS_SAMPLE,
        "floods": len(ids),
        "band_coverage": mean(["band_coverage"]),
        "band_coverage_with_reports": mean(["band_coverage_with_reports"]),
        "depth_mae_cm": {k: mean(["depth_mae_cm", k]) for k in ("simple_rule", "model", "model_with_reports")},
        "body_band_correct": {k: mean(["body_band_correct", k]) for k in ("simple_rule", "model", "model_with_reports")},
        "arrival_mae_h": {k: mean(["arrival_mae_h", k]) for k in ("simple_rule", "model")},
        "above_waist_recall": {k: mean(["above_waist_recall", k]) for k in ("simple_rule", "model", "model_with_reports")},
        "above_waist_false_alarm": {k: mean(["above_waist_false_alarm", k]) for k in ("simple_rule", "model", "model_with_reports")},
    }
    OUT.mkdir(exist_ok=True)
    (OUT / "backtest.json").write_text(json.dumps({"summary": summary, "per_flood": results}, indent=2))
    write_markdown(summary, results)
    print(f"\nDone in {time.time() - started:.0f}s. Results in {OUT}")


def write_markdown(summary, results):
    pct = lambda v: "n/a" if v is None else f"{v:.0%}"
    num = lambda v, u: "n/a" if v is None else f"{v:.1f} {u}"
    lines = [
        "# Backtest results",
        "",
        "> **SAMPLE DATA.** These numbers come from synthetic floods and only show that the pipeline works."
        " Do not quote them in the pitch. Re-run on the pilot area's real floods." if summary["is_sample_data"] else "",
        "",
        f"Leave-one-flood-out over {summary['floods']} floods, scored on hours with the gauge at or above waspada level.",
        "",
        "| Measure | Simple rule | Model | Model + neighbour reports |",
        "|---|---|---|---|",
        f"| Depth error (mean) | {num(summary['depth_mae_cm']['simple_rule'], 'cm')} | {num(summary['depth_mae_cm']['model'], 'cm')} | {num(summary['depth_mae_cm']['model_with_reports'], 'cm')} |",
        f"| Body band correct | {pct(summary['body_band_correct']['simple_rule'])} | {pct(summary['body_band_correct']['model'])} | {pct(summary['body_band_correct']['model_with_reports'])} |",
        f"| Real depth inside predicted band | (no band) | {pct(summary['band_coverage'])} | {pct(summary['band_coverage_with_reports'])} |",
        f"| Arrival time error (mean) | {num(summary['arrival_mae_h']['simple_rule'], 'h')} | {num(summary['arrival_mae_h']['model'], 'h')} | (unchanged) |",
        f"| Above-waist recall | {pct(summary['above_waist_recall']['simple_rule'])} | {pct(summary['above_waist_recall']['model'])} | {pct(summary['above_waist_recall']['model_with_reports'])} |",
        f"| Above-waist false alarms | {pct(summary['above_waist_false_alarm']['simple_rule'])} | {pct(summary['above_waist_false_alarm']['model'])} | {pct(summary['above_waist_false_alarm']['model_with_reports'])} |",
        "",
        "## Per hidden flood",
        "",
        "| Flood | Beyond past levels? | Rule error | Model error | + reports | Coverage | Band margin | Report weights (length km, prior) |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for f, r in results.items():
        w = r["learned"]
        lines.append(
            f"| {f} | {'yes' if r['beyond_history'] else 'no'} | {num(r['depth_mae_cm']['simple_rule'], 'cm')} | {num(r['depth_mae_cm']['model'], 'cm')} | "
            f"{num(r['depth_mae_cm']['model_with_reports'], 'cm')} | {pct(r['band_coverage'])} | {w['band_margin_cm']:.0f} cm | {w['length_km']}, {w['prior_k']} |"
        )
    (OUT / "backtest.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
