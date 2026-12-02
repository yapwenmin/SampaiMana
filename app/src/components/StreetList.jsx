import { BAND_COLOURS } from './FloodMap.jsx';
import { bandOf, rangeText, timeText } from '../lib/forecast.js';

/** JKKK view: streets sorted by risk, with active report counts. */
export default function StreetList({ meta, spotForecasts, reports, lang }) {
  const rows = meta.spots
    .map((s) => ({ s, f: spotForecasts[s.id], n: reports.filter((r) => r.spot === s.id).length }))
    .sort((a, b) => b.f.mid - a.f.mid);
  return (
    <section className="card">
      <h3>{lang === 'en' ? 'Streets by risk (JKKK view)' : 'Jalan mengikut risiko (paparan JKKK)'}</h3>
      <table className="streets">
        <thead>
          <tr>
            <th>{lang === 'en' ? 'Street' : 'Jalan'}</th>
            <th>{lang === 'en' ? 'Likely depth' : 'Dijangka'}</th>
            <th>{lang === 'en' ? 'When' : 'Bila'}</th>
            <th>{lang === 'en' ? 'Reports' : 'Laporan'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ s, f, n }) => (
            <tr key={s.id}>
              <td>
                <span className="dot" style={{ background: BAND_COLOURS[bandOf(meta.bands, f.mid).key] }} />
                {s.name}
              </td>
              <td>{rangeText(meta.bands, f.lo, f.hi, lang)}</td>
              <td>{timeText(f, meta, lang) ?? '–'}</td>
              <td>{n || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
