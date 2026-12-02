"""Body-height depth bands. Depth is always shown as a band, never as a single number.

This list is the single source of truth: export.py writes it into the app's data file,
so the app and the model always agree on where "knee" ends and "waist" begins.
"""

import math

# key, Malay label, English label, lower cm (inclusive), upper cm (exclusive), representative cm
BANDS = [
    ("kering", "Kering", "Dry", 0, 5, 0),
    ("buku_lali", "Paras buku lali", "Ankle", 5, 25, 15),
    ("lutut", "Paras lutut", "Knee", 25, 65, 45),
    ("pinggang", "Paras pinggang", "Waist", 65, 110, 90),
    ("dada", "Paras dada", "Chest", 110, 150, 130),
    ("kepala", "Atas kepala", "Above head", 150, math.inf, 170),
]

KEYS = [b[0] for b in BANDS]
WAIST_CM = 65  # lower edge of "pinggang": at or above this the alert becomes "leave now"
ARRIVAL_CM = 10  # street depth counted as "water has arrived"


def band_index(cm: float) -> int:
    for i, (_, _, _, lo, hi, _) in enumerate(BANDS):
        if lo <= cm < hi:
            return i
    return 0 if cm < 0 else len(BANDS) - 1


def band_key(cm: float) -> str:
    return BANDS[band_index(cm)][0]


def representative_cm(key: str) -> float:
    for k, _, _, _, _, rep in BANDS:
        if k == key:
            return rep
    raise KeyError(key)


def as_json():
    return [
        {"key": k, "ms": ms, "en": en, "lo": lo, "hi": None if math.isinf(hi) else hi, "rep": rep}
        for k, ms, en, lo, hi, rep in BANDS
    ]
