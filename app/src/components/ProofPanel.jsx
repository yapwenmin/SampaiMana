import { bandOf, rangeText } from '../lib/forecast.js';

const pct = (v) => (v == null ? 'n/a' : `${Math.round(v * 100)}%`);
const num = (v, u) => (v == null ? 'n/a' : `${v.toFixed(1)} ${u}`);

/** Predicted vs actual, with honest error. */
export default function ProofPanel({ meta, step, spotForecasts, lang }) {
  const bt = meta.backtest;
  const en = lang === 'en';
  return (
    <section className="card proof">
      <h3>{en ? 'How good is it?' : 'Sejauh mana tepat?'}</h3>
      {meta.is_sample_data && (
        <p className="note">
          {en
            ? 'SAMPLE DATA: these numbers come from synthetic floods and only show the method. Real numbers come from the pilot area.'
            : 'DATA CONTOH: angka ini daripada banjir sintetik dan hanya menunjukkan kaedah. Angka sebenar datang dari kawasan perintis.'}
        </p>
      )}
      {bt && (
        <>
          <p className="muted small">
            {en
              ? `Leave-one-flood-out test over ${bt.floods} past floods: each flood is hidden, predicted from the others, then compared with what happened.`
              : `Ujian satu-banjir-disorok bagi ${bt.floods} banjir lalu: setiap banjir disorok, diramal daripada banjir lain, kemudian dibanding dengan kejadian sebenar.`}
          </p>
          <table className="streets">
            <thead>
              <tr>
                <th />
                <th>{en ? 'Simple rule' : 'Peraturan mudah'}</th>
                <th>{en ? 'Model' : 'Model'}</th>
                <th>{en ? '+ reports' : '+ laporan'}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{en ? 'Depth error' : 'Ralat kedalaman'}</td>
                <td>{num(bt.depth_mae_cm.simple_rule, 'cm')}</td>
                <td>{num(bt.depth_mae_cm.model, 'cm')}</td>
                <td>{num(bt.depth_mae_cm.model_with_reports, 'cm')}</td>
              </tr>
              <tr>
                <td>{en ? 'Right body band' : 'Paras badan betul'}</td>
                <td>{pct(bt.body_band_correct.simple_rule)}</td>
                <td>{pct(bt.body_band_correct.model)}</td>
                <td>{pct(bt.body_band_correct.model_with_reports)}</td>
              </tr>
              <tr>
                <td>{en ? 'Real depth inside band' : 'Kedalaman sebenar dalam julat'}</td>
                <td>–</td>
                <td>{pct(bt.band_coverage)}</td>
                <td>{pct(bt.band_coverage_with_reports)}</td>
              </tr>
              <tr>
                <td>{en ? 'Arrival time error' : 'Ralat masa tiba'}</td>
                <td>{num(bt.arrival_mae_h.simple_rule, 'h')}</td>
                <td>{num(bt.arrival_mae_h.model, 'h')}</td>
                <td>–</td>
              </tr>
              <tr>
                <td>{en ? 'Caught "above waist"' : 'Kesan "atas pinggang"'}</td>
                <td>{pct(bt.above_waist_recall.simple_rule)}</td>
                <td>{pct(bt.above_waist_recall.model)}</td>
                <td>{pct(bt.above_waist_recall.model_with_reports)}</td>
              </tr>
            </tbody>
          </table>
        </>
      )}
      <h4>{en ? `This replay, at ${step.time.replace('T', ' ')}` : `Main semula ini, pada ${step.time.replace('T', ' ')}`}</h4>
      <table className="streets">
        <thead>
          <tr>
            <th>{en ? 'Street' : 'Jalan'}</th>
            <th>{en ? 'Predicted (next 12 h)' : 'Ramalan (12 jam)'}</th>
            <th>{en ? 'What happened' : 'Kejadian sebenar'}</th>
          </tr>
        </thead>
        <tbody>
          {meta.spots.map((s) => {
            const f = spotForecasts[s.id];
            const inside = f.actual_peak >= f.lo && f.actual_peak <= f.hi;
            return (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>{rangeText(meta.bands, f.lo, f.hi, lang)}</td>
                <td className={inside ? 'ok' : 'miss'}>
                  {bandOf(meta.bands, f.actual_peak)[en ? 'en' : 'ms']} {inside ? '✓' : '✗'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
