// Forecast logic for the app. The neighbour update mirrors model/sampaimana/neighbour.py:
// keep the two in step, since the report weights are learned in Python and used here.

export const C_CM = 10;
export const TOP_BAND = 'kepala';

// ---------- bands ----------

export function bandIndex(bands, cm) {
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    if (cm >= b.lo && (b.hi === null || cm < b.hi)) return i;
  }
  return cm < 0 ? 0 : bands.length - 1;
}

export const bandOf = (bands, cm) => bands[bandIndex(bands, cm)];

const short = (b, lang) =>
  lang === 'en' ? b.en.toLowerCase() : b.ms.replace(/^Paras /, '').toLowerCase();

/** "lutut hingga pinggang" / "knee to waist"; one band: "paras lutut" / "knee". */
export function rangeText(bands, lo, hi, lang = 'ms') {
  const a = bandOf(bands, lo);
  const b = bandOf(bands, hi);
  if (a.key === b.key) return lang === 'en' ? short(a, lang) : a.ms.toLowerCase();
  return lang === 'en' ? `${short(a, lang)} to ${short(b, lang)}` : `${short(a, lang)} hingga ${short(b, lang)}`;
}

/** Time window as text, or null when water is not expected within the horizon. */
export function timeText(f, meta, lang = 'ms') {
  if (f.mid < meta.arrival_cm && f.hi < meta.arrival_cm) return null;
  if (f.now >= meta.arrival_cm || f.arr_hi < 0.5) return lang === 'en' ? 'water is already here' : 'air sudah sampai';
  if (f.mid < meta.arrival_cm) {
    return lang === 'en' ? `possible within ${meta.horizon_h} hours` : `mungkin dalam ${meta.horizon_h} jam`;
  }
  const lo = Math.max(0, Math.floor(f.arr_lo));
  const hi = Math.max(lo + 1, Math.ceil(f.arr_hi));
  if (lo === 0) return lang === 'en' ? `within about ${hi} hours` : `dalam kira-kira ${hi} jam`;
  return lang === 'en' ? `in about ${lo} to ${hi} hours` : `dalam kira-kira ${lo} hingga ${hi} jam`;
}

// ---------- neighbour update ----------

export function reportError(depthCm, expectedCm, band) {
  const e = Math.log((depthCm + C_CM) / (Math.max(expectedCm, 0) + C_CM));
  // "Above head" only says "at least this deep": it may push forecasts up, never down.
  if (band === TOP_BAND && e < 0) return 0;
  return e;
}

/**
 * Factor for one street. reports: [{chainage_km, depth_cm, expected_cm, band}], already
 * filtered to those active now. Reports from below the street are ignored; prior_k pulls
 * the factor towards 1 so one odd report counts for little.
 */
export function neighbourFactor(targetChainage, reports, { length_km, prior_k }) {
  let num = 0;
  let den = prior_k;
  let used = 0;
  for (const r of reports) {
    const d = targetChainage - r.chainage_km;
    if (d < 0) continue;
    const w = Math.exp(-d / length_km);
    num += w * reportError(r.depth_cm, r.expected_cm, r.band);
    den += w;
    used += 1;
  }
  return { factor: Math.exp(num / den), used };
}

export const applyFactor = (cm, factor) => Math.max(0, (cm + C_CM) * factor - C_CM);

/** Reports active at replay hour t, with what the model expected at the reporter's spot then. */
export function activeReports(reports, t, data) {
  const { meta, steps } = data;
  const window = meta.neighbour.window_h;
  const byT = new Map(steps.map((s) => [s.t, s]));
  const spots = new Map(meta.spots.map((s) => [s.id, s]));
  return reports
    .filter((r) => r.t <= t && t <= r.t + window && spots.has(r.spot))
    .map((r) => {
      const step = byT.get(r.t);
      const rep = meta.bands.find((b) => b.key === r.band)?.rep ?? 0;
      return {
        ...r,
        depth_cm: rep,
        expected_cm: step ? step.spots[r.spot].now : 0,
        chainage_km: spots.get(r.spot).chainage_km,
      };
    });
}

/** Forecast for one street at one replay step, after neighbour reports. */
export function spotForecast(step, spot, reports, meta) {
  const base = step.spots[spot.id];
  const { factor, used } = neighbourFactor(spot.chainage_km, reports, meta.neighbour);
  return {
    ...base,
    base_mid: base.mid,
    lo: applyFactor(base.lo, factor),
    mid: applyFactor(base.mid, factor),
    hi: applyFactor(base.hi, factor),
    factor,
    reportsUsed: used,
  };
}

// ---------- house ----------

export function distanceKm(a, b) {
  const R = 6371;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function nearest(items, point) {
  let best = null;
  for (const it of items) {
    const d = distanceKm(point, it);
    if (!best || d < best.km) best = { item: it, km: d };
  }
  return best;
}

export const houseDepth = (streetCm, steps, stepCm) => Math.max(0, streetCm - steps * stepCm);

const MAX_KM_FROM_SPOT = 0.6;

/** Forecast inside one house: nearest street's forecast minus floor height. */
export function houseForecast(step, house, reports, meta) {
  const near = nearest(meta.spots, house);
  const street = spotForecast(step, near.item, reports, meta);
  const floor = (house.steps ?? 0) * meta.step_cm;
  const far = near.km > MAX_KM_FROM_SPOT;
  return {
    spot: near.item,
    km: near.km,
    street,
    lo: houseDepth(street.lo, house.steps ?? 0, meta.step_cm),
    mid: houseDepth(street.mid, house.steps ?? 0, meta.step_cm),
    hi: houseDepth(street.hi, house.steps ?? 0, meta.step_cm),
    now: houseDepth(street.now, house.steps ?? 0, meta.step_cm),
    arr_lo: street.arr_lo,
    arr_mid: street.arr_mid,
    arr_hi: street.arr_hi,
    floorCm: floor,
    conf: far ? 'rendah' : street.conf,
    farFromHistory: far,
  };
}

export const LEAVE_WITHIN_H = 6;

/**
 * Fixed rule, not AI: 'pindah' (leave now) when the likely depth inside the house reaches
 * waist and water is due within LEAVE_WITHIN_H hours (or already here); 'bersedia' (get
 * ready) when water may reach the house at all; else 'pantau' (watch).
 */
export function alertLevel(f, meta) {
  const soon = f.street.now >= meta.arrival_cm || (f.street.arr_lo ?? 0) <= LEAVE_WITHIN_H;
  if (f.mid >= meta.waist_cm && soon) return 'pindah';
  if (f.hi >= meta.arrival_cm || f.street.mid >= meta.arrival_cm) return 'bersedia';
  return 'pantau';
}

export const LEVEL_RANK = { pantau: 0, bersedia: 1, pindah: 2 };
