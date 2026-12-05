import { useState } from 'react';
import { nearest } from '../lib/forecast.js';
import BodyLevel from './BodyLevel.jsx';

const REPORT_BANDS = ['buku_lali', 'lutut', 'pinggang', 'dada'];

/** One-tap neighbour report: "Air sampai buku lali / lutut / pinggang / dada". */
export default function ReportPanel({ meta, onReport, lang, big = false }) {
  const [spot, setSpot] = useState(meta.spots[1]?.id ?? meta.spots[0].id);
  const [status, setStatus] = useState(null);

  const locate = () => {
    if (!navigator.geolocation) return setStatus(lang === 'en' ? 'Location not available' : 'Lokasi tidak tersedia');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const n = nearest(meta.spots, { lat: p.coords.latitude, lon: p.coords.longitude });
        setSpot(n.item.id);
        setStatus(
          n.km > 1
            ? lang === 'en'
              ? `You are ${n.km.toFixed(1)} km from the pilot area; pick a street`
              : `Anda ${n.km.toFixed(1)} km dari kawasan perintis; pilih jalan`
            : null,
        );
      },
      () => setStatus(lang === 'en' ? 'Could not get location' : 'Tidak dapat lokasi'),
    );
  };

  const send = async (band) => {
    setStatus('…');
    try {
      await onReport({ spot, band });
      const b = meta.bands.find((x) => x.key === band);
      setStatus(lang === 'en' ? `Sent: ${b.en}. Thank you!` : `Dihantar: ${b.ms}. Terima kasih!`);
    } catch (e) {
      setStatus(`${lang === 'en' ? 'Not sent' : 'Tidak dihantar'}: ${e.message ?? e}`);
    }
  };

  return (
    <section className={`card report ${big ? 'report-big' : ''}`}>
      <h3>{lang === 'en' ? 'Water at my gate' : 'Air sampai mana di pagar saya?'}</h3>
      <div className="row">
        <select value={spot} onChange={(e) => setSpot(e.target.value)}>
          {meta.spots.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button type="button" className="secondary" onClick={locate}>
          📍 {lang === 'en' ? 'My location' : 'Lokasi saya'}
        </button>
      </div>
      <div className="report-buttons">
        {REPORT_BANDS.map((k) => {
          const b = meta.bands.find((x) => x.key === k);
          return (
            <button type="button" key={k} onClick={() => send(k)}>
              <span className="icon">
                <BodyLevel band={k} size={big ? 58 : 48} />
              </span>
              {lang === 'en' ? b.en : b.ms.replace('Paras ', '')}
            </button>
          );
        })}
      </div>
      {status && <p className="muted">{status}</p>}
    </section>
  );
}
