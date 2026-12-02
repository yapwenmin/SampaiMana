import { nearest, rangeText, timeText } from '../lib/forecast.js';
import { CONF_TEXT, LEVEL_TITLE, LOW_CONF_NOTE, OFFICIAL_FIRST, OFFICIAL_TEXT, actionsFor } from '../lib/text.js';

export default function ForecastCard({ f, level, step, meta, house, lang }) {
  const range = rangeText(meta.bands, f.lo, f.hi, lang);
  const time = timeText(f.street, meta, lang);
  const dry = f.hi < 5 && f.street.hi < meta.arrival_cm;
  const centre = nearest(meta.relief_centres ?? [], house)?.item?.name ?? '';
  const who = house.label || (lang === 'en' ? 'Your house' : 'Rumah anda');

  return (
    <section className={`card forecast level-${level}`}>
      <div className="forecast-head">
        <span className="level-badge">{LEVEL_TITLE[level][lang]}</span>
        <span className={`official official-${step.official}`}>
          {lang === 'en' ? 'Official' : 'Rasmi'} ({meta.gauge.name.split(' (')[0]}): {OFFICIAL_TEXT[step.official][lang]}
        </span>
      </div>
      <h2>{who}</h2>
      {dry ? (
        <p className="big">{lang === 'en' ? 'Not expected to flood in the next 12 hours' : 'Tidak dijangka banjir dalam 12 jam lagi'}</p>
      ) : (
        <p className="big">
          {lang === 'en' ? 'Likely ' : 'Dijangka '}
          <strong>{range}</strong>
          {lang === 'en' ? ' inside the house' : ' di dalam rumah'}
          {time ? (
            <>
              , <strong>{time}</strong>
            </>
          ) : null}
        </p>
      )}
      <p className="muted">
        {CONF_TEXT[f.conf][lang]} · {lang === 'en' ? 'street' : 'jalan'} {f.spot.name}:{' '}
        {rangeText(meta.bands, f.street.lo, f.street.hi, lang)} · {lang === 'en' ? 'floor' : 'lantai'} +{f.floorCm} cm
        {f.street.reportsUsed ? (
          <> · {lang === 'en' ? `${f.street.reportsUsed} neighbour report(s) used` : `${f.street.reportsUsed} laporan jiran digunakan`}</>
        ) : null}
      </p>
      {f.conf === 'rendah' && <p className="note">{LOW_CONF_NOTE[lang]}</p>}
      <ol className="actions">
        {actionsFor(level, lang, centre).map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ol>
      <p className="muted small">{OFFICIAL_FIRST[lang]}</p>
    </section>
  );
}
