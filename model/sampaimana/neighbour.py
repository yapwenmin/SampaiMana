"""Neighbour update: reports from upstream shift forecasts for streets downstream.

Mirrors app/src/lib/forecast.js (neighbourFactor / applyFactor). Keep the two in step.

Works in ratios, because "upstream is 40% deeper than expected" carries over to the streets
below better than "upstream is 30 cm deeper":

    e_r      = log((reported_cm + C) / (expected_cm + C))      C = 10 cm, so dry spots stay finite
    w_r      = exp(-d_r / length_km)                            d_r = km downstream from reporter
    factor   = exp( sum(w_r * e_r) / (prior_k + sum(w_r)) )
    new_cm   = (old_cm + C) * factor - C

An "above head" report is a lower bound: it can push forecasts up but never down.

expected_cm is the model's estimate of the depth at the reporter's spot right now. Reports from
below the target street are ignored. prior_k pulls the factor towards 1, so one odd report
counts for little while several agreeing reports move the forecast. A report stays active
for REPORT_WINDOW_H hours.
"""

from __future__ import annotations

import itertools
import math

import numpy as np
import pandas as pd

REPORT_WINDOW_H = 3
C_CM = 10.0


TOP_BAND = "kepala"  # "above head" only says "at least this deep"


def report_error(depth_cm: float, expected_cm: float, band: str | None = None) -> float:
    e = math.log((depth_cm + C_CM) / (max(expected_cm, 0.0) + C_CM))
    if band == TOP_BAND and e < 0:
        return 0.0  # the water may be far above head; never let this report pull a forecast down
    return e


def neighbour_factor(target_chainage: float, reports: list[dict], length_km: float, prior_k: float) -> float:
    """Factor for one street from active reports (each with chainage_km, depth_cm, expected_cm)."""
    num, den = 0.0, prior_k
    for r in reports:
        d = target_chainage - r["chainage_km"]
        if d < 0:
            continue
        w = math.exp(-d / length_km)
        num += w * report_error(r["depth_cm"], r["expected_cm"], r.get("band"))
        den += w
    return math.exp(num / den)


def apply_factor(cm, factor):
    return np.clip((np.asarray(cm, dtype=float) + C_CM) * factor - C_CM, 0, None)


def _pairs(test: pd.DataFrame, pred: pd.DataFrame, reports: list[dict], spots: dict):
    """Every (forecast row, active upstream report) pair: row index, distance km, report error."""
    if not reports:
        return np.array([], int), np.array([]), np.array([])
    pos = {(s, t): i for i, (s, t) in enumerate(zip(test.spot, test.t))}
    now = pred.now_mid.to_numpy()
    rep_t = np.array([r["t"] for r in reports])
    rep_ch = np.array([spots[r["spot"]]["chainage_km"] for r in reports])
    rep_err = np.array(
        [report_error(r["depth_cm"], now[pos[(r["spot"], r["t"])]], r.get("band")) if (r["spot"], r["t"]) in pos else np.nan for r in reports]
    )
    row_t = test.t.to_numpy()
    row_ch = np.array([spots[s]["chainage_km"] for s in test.spot])
    dt = row_t[:, None] - rep_t[None, :]
    dist = row_ch[:, None] - rep_ch[None, :]
    ok = (dt >= 0) & (dt <= REPORT_WINDOW_H) & (dist >= 0) & np.isfinite(rep_err)[None, :]
    rows, cols = np.nonzero(ok)
    return rows, dist[rows, cols], rep_err[cols]


def _factors(n: int, pairs, length_km: float, prior_k: float) -> np.ndarray:
    rows, dist, err = pairs
    w = np.exp(-dist / length_km)
    return np.exp(np.bincount(rows, w * err, minlength=n) / (prior_k + np.bincount(rows, w, minlength=n)))


def apply_reports(test: pd.DataFrame, pred: pd.DataFrame, reports: list[dict], spots: dict, length_km: float, prior_k: float, pairs=None):
    """Return depth lo/mid/hi after applying reports active at each forecast hour."""
    pairs = pairs if pairs is not None else _pairs(test, pred, reports, spots)
    f = _factors(len(test), pairs, length_km, prior_k)
    return {n: apply_factor(pred[f"depth_{n}"].to_numpy(), f) for n in ("lo", "mid", "hi")}


def fit_weights(folds: list[tuple[pd.DataFrame, pd.DataFrame, list[dict]]], spots: dict):
    """Grid-search length_km and prior_k to minimise depth error on held-out training floods."""
    prepared = [(test, pred, _pairs(test, pred, reports, spots)) for test, pred, reports in folds]
    best = None
    for length_km, prior_k in itertools.product([1.0, 2.0, 4.0, 8.0], [0.5, 1.0, 2.0, 4.0, 8.0]):
        err = []
        for test, pred, pairs in prepared:
            mid = apply_reports(test, pred, [], spots, length_km, prior_k, pairs=pairs)["mid"]
            err.append(np.abs(mid - test.peak_12h.to_numpy()))
        mae = float(np.concatenate(err).mean())
        if best is None or mae < best[0]:
            best = (mae, length_km, prior_k)
    return {"length_km": best[1], "prior_k": best[2]}
