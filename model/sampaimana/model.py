"""Range model: low / middle / high estimates of peak depth and arrival time at each spot."""

from __future__ import annotations

import warnings

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor

from .bands import ARRIVAL_CM

# rel_* are gauge levels relative to the level at which water reaches that street.
# base_* are the simple rule's answer for that street ("what happened at this gauge level
# before"), so the model starts from each street's own history and learns corrections from
# how fast the river is rising, the upstream gauge and rain.
FEATURES = ["rel_river_m", "rel_upstream_m", "rise_3h", "rain24_mm", "dist_river_m", "chainage_km", "base_depth", "base_arr"]
QUANTILES = (0.1, 0.5, 0.9)
NAMES = ("lo", "mid", "hi")
STEP_CM = 17  # one step up from the road, in cm


def _gbm(q: float | None) -> HistGradientBoostingRegressor:
    kw = dict(max_iter=120, learning_rate=0.1, max_leaf_nodes=15, min_samples_leaf=20, random_state=0)
    if q is None:
        return HistGradientBoostingRegressor(loss="absolute_error", **kw)
    return HistGradientBoostingRegressor(loss="quantile", quantile=q, **kw)


def _with_baseline(train: pd.DataFrame, rows: pd.DataFrame) -> pd.DataFrame:
    return pd.concat([rows, baseline_predict(train, rows)], axis=1)


def _out_of_flood_baseline(df: pd.DataFrame) -> pd.DataFrame:
    """Baseline for each training flood computed only from the other floods (no leakage)."""
    parts = [_with_baseline(df[df.flood != f], df[df.flood == f]) for f in df.flood.unique()]
    return pd.concat(parts).loc[df.index]


def _break_ties(y: pd.Series, seed: int = 0) -> np.ndarray:
    """Quantile boosting stalls when many targets tie with its starting guess (dry rows at
    exactly 0 cm, or water already arrived at exactly 0 h). Sub-centimetre / sub-minute
    jitter breaks the tie without changing any visible answer."""
    y = y.to_numpy(dtype=float)
    return y + np.random.default_rng(seed).uniform(0, 1, len(y)) * (y < 1)


class RangeModel:
    # Extra cm added below the low and above the high estimate, learned on floods the model
    # did not see (see calibrate_margin) so the band covers about 80% of real depths.
    band_margin_cm: float = 0.0

    def fit(self, df: pd.DataFrame) -> "RangeModel":
        self.history = df
        df = _out_of_flood_baseline(df)
        X = df[FEATURES]
        depth_y = _break_ties(df.peak_12h)
        self.depth = {n: _gbm(q).fit(X, depth_y) for n, q in zip(NAMES, QUANTILES)}
        arr = df[df.arrival_h.notna()]
        arr_y = _break_ties(arr.arrival_h) * np.where(arr.arrival_h < 1, 0.1, 1)  # stay under 6 minutes
        self.arrival = {n: _gbm(q).fit(arr[FEATURES], arr_y) for n, q in zip(NAMES, QUANTILES)}
        self.now = _gbm(None).fit(X, _break_ties(df.depth_now))
        self.max_river = df.river_m.max()
        self.max_upstream = df.upstream_m.max()
        return self

    def predict(self, df: pd.DataFrame) -> pd.DataFrame:
        df = _with_baseline(self.history, df)
        X = df[FEATURES]
        out = pd.DataFrame(index=df.index)
        d = np.sort(np.column_stack([self.depth[n].predict(X) for n in NAMES]), axis=1)
        a = np.sort(np.column_stack([self.arrival[n].predict(X) for n in NAMES]), axis=1)
        # Widen only where the model already expects some water: the margin was measured on
        # flood hours, and adding it to a dry forecast would turn "dry" into "maybe ankle".
        wet = d[:, 2] >= ARRIVAL_CM
        d[wet, 0] -= self.band_margin_cm
        d[wet, 2] += self.band_margin_cm
        for i, n in enumerate(NAMES):
            out[f"depth_{n}"] = np.clip(d[:, i], 0, None)
            out[f"arr_{n}"] = np.clip(a[:, i], 0, 12)
        out["now_mid"] = np.clip(self.now.predict(X), 0, None)
        out["confidence"] = [
            confidence(r.depth_lo, r.depth_hi, r.river_m > self.max_river or r.upstream_m > self.max_upstream)
            for r in pd.concat([out, df[["river_m", "upstream_m"]]], axis=1).itertuples()
        ]
        return out


def confidence(lo: float, hi: float, beyond_history: bool) -> str:
    """tinggi / sederhana / rendah. Low whenever the river is above anything seen before.

    A band up to about two body bands wide (knee to waist) is high; wider is medium, then low.
    """
    if beyond_history:
        return "rendah"
    width = hi - lo
    if width <= 70:
        return "tinggi"
    if width <= 120:
        return "sederhana"
    return "rendah"


def calibrate_margin(folds, target: float = 0.8, alert_level: float = 21.0) -> float:
    """Smallest margin (cm) so the band covers `target` of real depths on held-out floods."""
    truth, lo, hi = [], [], []
    for test, pred, _ in folds:
        alert = (test.river_m >= alert_level).to_numpy()
        truth.append(test.peak_12h.to_numpy()[alert])
        lo.append(pred.depth_lo.to_numpy()[alert])
        hi.append(pred.depth_hi.to_numpy()[alert])
    truth, lo, hi = map(np.concatenate, (truth, lo, hi))
    wet = hi >= ARRIVAL_CM  # same rule as RangeModel.predict
    for m in range(0, 205, 5):
        if np.mean((truth >= lo - m * wet) & (truth <= hi + m * wet)) >= target:
            return float(m)
    return 200.0


def baseline_predict(train: pd.DataFrame, test: pd.DataFrame, k: int = 5) -> pd.DataFrame:
    """Simple rule: 'same depth as past floods when the gauge was at this level', per spot."""
    out = pd.DataFrame(index=test.index, columns=["base_depth", "base_arr"], dtype=float)
    for spot, rows in test.groupby("spot"):
        past = train[train.spot == spot]
        dist = np.abs(rows.river_m.to_numpy()[:, None] - past.river_m.to_numpy()[None, :])
        nearest = np.argsort(dist, axis=1)[:, :k]
        out.loc[rows.index, "base_depth"] = np.median(past.peak_12h.to_numpy()[nearest], axis=1)
        arr = past.arrival_h.to_numpy()[nearest]
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN rows: never flooded nearby
            out.loc[rows.index, "base_arr"] = np.nanmedian(arr, axis=1)
    return out


def house_depth(street_cm: float, steps: int) -> float:
    """Street depth minus floor height gives depth inside the house."""
    return max(0.0, street_cm - steps * STEP_CM)
