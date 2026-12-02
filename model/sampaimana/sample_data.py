"""SAMPLE DATA ONLY: synthetic flood nights for building and demoing the pipeline.

None of these numbers are real JPS readings or real flood depths. They are shaped like
an east coast monsoon flood (a river rising over a day or two) so the model, backtest
and app can be built before the pilot area's real records are collected.

To use real data, replace `load_floods()` with a loader that returns the same columns
(see data/README.md). Do not quote any result computed from this file in the pitch.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from .bands import ARRIVAL_CM, BANDS, band_index, representative_cm

IS_SAMPLE = True

# Gauge on the main river. Levels in metres above the gauge datum.
GAUGE = {
    "id": "stesen_contoh",
    "name": "Stesen Contoh (sample gauge)",
    "levels": {"normal": 18.0, "waspada": 21.0, "amaran": 23.0, "bahaya": 25.0},
}

# Streets in the pilot area, upstream to downstream.
# chainage_km: distance downstream from the gauge. threshold_m: gauge level at which water
# starts to reach the street. sens_cm_per_m: how fast street depth grows per metre above it.
SPOTS = [
    {"id": "s1", "name": "Kg. Hulu", "lat": 5.4960, "lon": 102.1975, "chainage_km": 0.8, "threshold_m": 21.6, "dist_river_m": 60, "sens_cm_per_m": 32, "lag_h": 1.0},
    {"id": "s2", "name": "Taman Seri", "lat": 5.5035, "lon": 102.2030, "chainage_km": 1.9, "threshold_m": 22.4, "dist_river_m": 180, "sens_cm_per_m": 27, "lag_h": 1.8},
    {"id": "s3", "name": "Kg. Tengah", "lat": 5.5110, "lon": 102.2000, "chainage_km": 3.0, "threshold_m": 21.9, "dist_river_m": 90, "sens_cm_per_m": 36, "lag_h": 2.6},
    {"id": "s4", "name": "Jalan Masjid", "lat": 5.5180, "lon": 102.2060, "chainage_km": 4.1, "threshold_m": 23.0, "dist_river_m": 320, "sens_cm_per_m": 25, "lag_h": 3.4},
    {"id": "s5", "name": "Kg. Pasir", "lat": 5.5255, "lon": 102.2020, "chainage_km": 5.2, "threshold_m": 22.1, "dist_river_m": 70, "sens_cm_per_m": 38, "lag_h": 4.2},
    {"id": "s6", "name": "Taman Bakti", "lat": 5.5330, "lon": 102.2085, "chainage_km": 6.3, "threshold_m": 23.4, "dist_river_m": 400, "sens_cm_per_m": 22, "lag_h": 5.0},
    {"id": "s7", "name": "Kg. Baru", "lat": 5.5400, "lon": 102.2045, "chainage_km": 7.2, "threshold_m": 22.3, "dist_river_m": 110, "sens_cm_per_m": 34, "lag_h": 5.8},
    {"id": "s8", "name": "Lorong Hilir", "lat": 5.5470, "lon": 102.2100, "chainage_km": 8.1, "threshold_m": 22.8, "dist_river_m": 240, "sens_cm_per_m": 29, "lag_h": 6.5},
]

RELIEF_CENTRES = [
    {"name": "PPS Sekolah Kebangsaan Contoh (sample)", "lat": 5.5150, "lon": 102.2190},
    {"name": "PPS Dewan Orang Ramai Contoh (sample)", "lat": 5.5420, "lon": 102.2230},
]

RIVER_LINE = [
    [5.4900, 102.1960], [5.4980, 102.1990], [5.5060, 102.2010], [5.5140, 102.2025],
    [5.5220, 102.2030], [5.5300, 102.2050], [5.5380, 102.2060], [5.5460, 102.2080], [5.5540, 102.2090],
]

# Flood nights: peak gauge level, hours to peak, how soaked the ground already was (0 to 1).
FLOODS = [
    {"id": "f2014", "name": "Banjir 2014 (contoh)", "start": "2014-12-21T06:00", "peak_m": 26.6, "tp_h": 40, "soak": 0.95},
    {"id": "f2017", "name": "Banjir 2017 (contoh)", "start": "2017-01-02T12:00", "peak_m": 24.1, "tp_h": 30, "soak": 0.6},
    {"id": "f2020", "name": "Banjir 2020 (contoh)", "start": "2020-12-04T00:00", "peak_m": 23.3, "tp_h": 26, "soak": 0.4},
    {"id": "f2021", "name": "Banjir 2021 (contoh)", "start": "2021-12-17T18:00", "peak_m": 25.1, "tp_h": 22, "soak": 0.8},
    {"id": "f2022", "name": "Banjir 2022 (contoh)", "start": "2022-11-30T06:00", "peak_m": 23.9, "tp_h": 34, "soak": 0.3},
    {"id": "f2024", "name": "Banjir 2024 (contoh)", "start": "2024-11-28T18:00", "peak_m": 24.7, "tp_h": 28, "soak": 0.7},
    {"id": "f2025", "name": "Banjir 2025 (contoh)", "start": "2025-11-25T00:00", "peak_m": 24.4, "tp_h": 24, "soak": 0.55},
]

HOURS = 96
HORIZON_H = 12
BASE_M = 17.5
UPSTREAM_LEAD_H = 4
UPSTREAM_OFFSET_M = 3.0


def _hydrograph(peak: float, tp: float, hours: np.ndarray, a: float = 3.0) -> np.ndarray:
    x = np.clip(hours, 0, None) / tp
    shape = np.where(x > 0, x**a * np.exp(a * (1 - x)), 0.0)
    return BASE_M + (peak - BASE_M) * shape


def _river(flood: dict, rng: np.random.Generator):
    hours = np.arange(HOURS, dtype=float)
    river = _hydrograph(flood["peak_m"], flood["tp_h"], hours) + rng.normal(0, 0.03, HOURS)
    upstream = _hydrograph(flood["peak_m"], flood["tp_h"], hours + UPSTREAM_LEAD_H) + UPSTREAM_OFFSET_M
    upstream += rng.normal(0, 0.03, HOURS)
    # Rain falls before and during the rise; the 24 h total is what the model sees.
    hourly_rain = np.clip(
        (8 + 6 * flood["soak"]) * np.exp(-0.5 * ((hours - flood["tp_h"] * 0.55) / 9) ** 2)
        + rng.gamma(0.5, 0.6, HOURS),
        0,
        None,
    )
    rain24 = np.convolve(hourly_rain, np.ones(24), mode="full")[:HOURS] + 60 * flood["soak"]
    return hours, river, upstream, rain24


def _local_effect(rng: np.random.Generator) -> np.ndarray:
    """Per flood, a smooth along-river multiplier the gauge cannot see: local rain on a
    tributary, debris at a bridge, a blocked culvert. Neighbouring streets share it, so an
    upstream resident's report carries information for the streets just below.

    This is the situation neighbour reports are meant for, built in on purpose. Any benefit
    from reports on SAMPLE data is therefore by construction; only real floods can test it.
    """
    knots_km = np.linspace(0, 9, 4)
    knots = rng.normal(0, 0.35, len(knots_km))
    chain = np.array([s["chainage_km"] for s in SPOTS])
    return np.clip(1 + np.interp(chain, knots_km, knots), 0.5, 1.6)


def _street_depth(spot: dict, flood: dict, hours, river, rng, local: float) -> np.ndarray:
    lagged = np.interp(hours - spot["lag_h"], hours, river, left=BASE_M)
    rate = np.gradient(river)
    rate_lagged = np.interp(hours - spot["lag_h"], hours, rate, left=0)
    excess = np.clip(lagged - spot["threshold_m"], 0, None)
    # Soaked ground and a fast-rising river both push water higher than gauge level alone.
    depth = excess * spot["sens_cm_per_m"] * (0.75 + 0.5 * flood["soak"]) * (1 + 0.6 * np.clip(rate_lagged, 0, None)) * local
    depth = depth + rng.normal(0, 4, len(hours)) * (depth > 0)
    return np.clip(depth, 0, None)


def load_floods(seed: int = 7) -> pd.DataFrame:
    """One row per (flood, spot, issue hour) with features and targets."""
    rng = np.random.default_rng(seed)
    rows = []
    for flood in FLOODS:
        hours, river, upstream, rain24 = _river(flood, rng)
        local = _local_effect(rng)
        for spot, spot_local in zip(SPOTS, local):
            depth = _street_depth(spot, flood, hours, river, rng, spot_local)
            for t in range(3, HOURS - HORIZON_H):
                window = depth[t : t + HORIZON_H + 1]
                reached = np.nonzero(window >= ARRIVAL_CM)[0]
                rows.append(
                    {
                        "flood": flood["id"],
                        "spot": spot["id"],
                        "t": t,
                        "river_m": river[t],
                        "rise_3h": river[t] - river[t - 3],
                        "upstream_m": upstream[t],
                        "rain24_mm": rain24[t],
                        "threshold_m": spot["threshold_m"],
                        "dist_river_m": spot["dist_river_m"],
                        "chainage_km": spot["chainage_km"],
                        "rel_river_m": river[t] - spot["threshold_m"],
                        "rel_upstream_m": upstream[t] - UPSTREAM_OFFSET_M - spot["threshold_m"],
                        "depth_now": depth[t],
                        "peak_12h": window.max(),
                        "arrival_h": float(reached[0]) if len(reached) else np.nan,
                    }
                )
    return pd.DataFrame(rows)


def simulate_reports(df: pd.DataFrame, flood_id: str, seed: int = 11, p: float = 0.25, wrong: float = 0.1):
    """Neighbour reports for one flood: residents tap the body band they see at their gate.

    Most reports are the true band; a share are wrong, to test that odd reports count for little.
    """
    rng = np.random.default_rng(seed)
    sub = df[(df.flood == flood_id) & (df.depth_now >= 5)]
    reports = []
    for row in sub.itertuples():
        if rng.random() > p:
            continue
        idx = band_index(row.depth_now)
        if rng.random() < wrong:
            idx = int(rng.integers(1, len(BANDS) - 1))
        key = BANDS[idx][0]
        reports.append({"spot": row.spot, "t": int(row.t), "band": key, "depth_cm": representative_cm(key)})
    return reports
