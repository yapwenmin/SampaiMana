import { describe, expect, it } from 'vitest';
import { alertLevel, applyFactor, bandIndex, houseDepth, neighbourFactor, rangeText, reportError } from './forecast.js';

const bands = [
  { key: 'kering', ms: 'Kering', en: 'Dry', lo: 0, hi: 5, rep: 0 },
  { key: 'buku_lali', ms: 'Paras buku lali', en: 'Ankle', lo: 5, hi: 25, rep: 15 },
  { key: 'lutut', ms: 'Paras lutut', en: 'Knee', lo: 25, hi: 65, rep: 45 },
  { key: 'pinggang', ms: 'Paras pinggang', en: 'Waist', lo: 65, hi: 110, rep: 90 },
  { key: 'dada', ms: 'Paras dada', en: 'Chest', lo: 110, hi: 150, rep: 130 },
  { key: 'kepala', ms: 'Atas kepala', en: 'Above head', lo: 150, hi: null, rep: 170 },
];
const weights = { length_km: 2, prior_k: 2 };

describe('bands', () => {
  it('maps cm to body bands', () => {
    expect(bands[bandIndex(bands, 0)].key).toBe('kering');
    expect(bands[bandIndex(bands, 30)].key).toBe('lutut');
    expect(bands[bandIndex(bands, 65)].key).toBe('pinggang');
    expect(bands[bandIndex(bands, 400)].key).toBe('kepala');
  });
  it('shows a range, never a number', () => {
    expect(rangeText(bands, 30, 90, 'ms')).toBe('lutut hingga pinggang');
    expect(rangeText(bands, 30, 90, 'en')).toBe('knee to waist');
    expect(rangeText(bands, 30, 40, 'ms')).toBe('paras lutut');
  });
});

describe('neighbour update', () => {
  const up = (depth, expected, band) => ({ chainage_km: 1, depth_cm: depth, expected_cm: expected, band });

  it('no reports leaves the forecast alone', () => {
    expect(neighbourFactor(3, [], weights).factor).toBe(1);
  });
  it('a deeper-than-expected upstream report raises downstream forecasts', () => {
    const { factor } = neighbourFactor(3, [up(90, 45)], weights);
    expect(factor).toBeGreaterThan(1);
    expect(applyFactor(50, factor)).toBeGreaterThan(50);
  });
  it('ignores reports from downstream', () => {
    expect(neighbourFactor(0.5, [up(90, 45)], weights)).toEqual({ factor: 1, used: 0 });
  });
  it('one report counts for less than several agreeing ones', () => {
    const one = neighbourFactor(2, [up(90, 45)], weights).factor;
    const three = neighbourFactor(2, [up(90, 45), up(90, 45), up(90, 45)], weights).factor;
    expect(three).toBeGreaterThan(one);
  });
  it('nearer reports weigh more than far ones', () => {
    const near = neighbourFactor(1.5, [up(90, 45)], weights).factor;
    const far = neighbourFactor(8, [up(90, 45)], weights).factor;
    expect(near).toBeGreaterThan(far);
  });
  it('"above head" never pulls a forecast down', () => {
    expect(reportError(170, 250, 'kepala')).toBe(0);
    expect(reportError(170, 100, 'kepala')).toBeGreaterThan(0);
  });
});

describe('house and alert', () => {
  const meta = { waist_cm: 65, arrival_cm: 10 };
  it('subtracts floor height', () => {
    expect(houseDepth(80, 2, 17)).toBe(46);
    expect(houseDepth(20, 3, 17)).toBe(0);
  });
  it('leave now at waist inside the house, once water is due within 6 hours', () => {
    const street = { mid: 100, now: 0, arr_lo: 3 };
    expect(alertLevel({ lo: 50, mid: 70, hi: 100, street }, meta)).toBe('pindah');
    expect(alertLevel({ lo: 50, mid: 70, hi: 100, street: { ...street, arr_lo: 9 } }, meta)).toBe('bersedia');
    expect(alertLevel({ lo: 50, mid: 70, hi: 100, street: { ...street, arr_lo: 9, now: 30 } }, meta)).toBe('pindah');
    expect(alertLevel({ lo: 0, mid: 20, hi: 50, street: { mid: 50, now: 0, arr_lo: 2 } }, meta)).toBe('bersedia');
    expect(alertLevel({ lo: 0, mid: 0, hi: 0, street: { mid: 0, now: 0, arr_lo: 12 } }, meta)).toBe('pantau');
  });
});
