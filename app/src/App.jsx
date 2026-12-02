import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FloodMap from './components/FloodMap.jsx';
import ForecastCard from './components/ForecastCard.jsx';
import HouseSetup from './components/HouseSetup.jsx';
import ProofPanel from './components/ProofPanel.jsx';
import ReportPanel from './components/ReportPanel.jsx';
import StreetList from './components/StreetList.jsx';
import { LEVEL_RANK, activeReports, alertLevel, houseForecast, nearest, rangeText, spotForecast, timeText } from './lib/forecast.js';
import { alertMessage } from './lib/text.js';
import { createStore } from './lib/store.js';
import { sendTelegram } from './lib/alert.js';
import { OFFICIAL_TEXT } from './lib/text.js';

const HOUSE_KEY = 'sampaimana.house';
const ALERT_HOLD_H = 6;
const SPEEDS = [
  { ms: 1500, label: '1×' },
  { ms: 700, label: '2×' },
  { ms: 300, label: '5×' },
];

const role = new URLSearchParams(location.search).get('role'); // 'lapor' = reporter phone only

function loadHouse(meta) {
  try {
    const h = JSON.parse(localStorage.getItem(HOUSE_KEY));
    if (h?.lat) return h;
  } catch {}
  // Demo default: a single-storey house beside the fifth street, two steps up.
  const s = meta.spots[4] ?? meta.spots[0];
  return { lat: s.lat + 0.0008, lon: s.lon + 0.0015, steps: 2, label: '', last_band: null };
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [lang, setLang] = useState('ms');
  const [store, setStore] = useState(null);

  useEffect(() => {
    fetch('/data/replay.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`replay.json: ${r.status}`))))
      .then(setData)
      .catch((e) => setError(String(e)));
    createStore().then(setStore);
  }, []);

  if (error) return <div className="center">Tidak dapat memuatkan data: {error}</div>;
  if (!data || !store) return <div className="center">Memuatkan…</div>;
  if (role === 'lapor') return <ReporterView data={data} store={store} lang={lang} setLang={setLang} />;
  return <Dashboard data={data} store={store} lang={lang} setLang={setLang} />;
}

function Header({ lang, setLang, children }) {
  return (
    <header className="top">
      <div>
        <h1>SampaiMana</h1>
        <span className="tagline">{lang === 'en' ? 'How far will the flood reach?' : 'Banjir sampai mana?'}</span>
      </div>
      <div className="row">
        {children}
        <button type="button" className="secondary" onClick={() => setLang(lang === 'ms' ? 'en' : 'ms')}>
          {lang === 'ms' ? 'EN' : 'BM'}
        </button>
      </div>
    </header>
  );
}

function SampleBanner({ meta, lang }) {
  if (!meta.is_sample_data) return null;
  return (
    <div className="banner">
      {lang === 'en'
        ? `SAMPLE DATA. Place, gauge, streets and flood depths are made up for the demo. This replay is "${meta.flood.name}".`
        : `DATA CONTOH. Tempat, stesen, jalan dan kedalaman banjir direka untuk demo. Main semula ini ialah "${meta.flood.name}".`}
    </div>
  );
}

function ReporterView({ data, store, lang, setLang }) {
  const add = (r) => store.add({ ...r, source: 'judge' });
  return (
    <div className="app reporter">
      <Header lang={lang} setLang={setLang} />
      <SampleBanner meta={data.meta} lang={lang} />
      <ReportPanel meta={data.meta} onReport={add} lang={lang} big />
      {store.mode === 'local' && (
        <p className="note">
          {lang === 'en'
            ? 'Offline mode: reports reach other tabs in this browser only. Set up Supabase to send from another phone.'
            : 'Mod luar talian: laporan hanya sampai ke tab lain dalam pelayar ini. Sediakan Supabase untuk hantar dari telefon lain.'}
        </p>
      )}
    </div>
  );
}

function Dashboard({ data, store, lang, setLang }) {
  const { meta, steps } = data;
  const [idx, setIdx] = useState(() => Math.max(0, steps.findIndex((s) => s.official !== 'normal') - 2));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(SPEEDS[0].ms);
  const [useNight, setUseNight] = useState(true);
  const [live, setLive] = useState([]);
  const [house, setHouse] = useState(() => loadHouse(meta));
  const [pickMode, setPickMode] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [tab, setTab] = useState('rumah');

  const step = steps[idx];
  const tRef = useRef(step.t);
  tRef.current = step.t;

  // Replay clock.
  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      setIdx((i) => {
        if (i >= steps.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, speed);
    return () => clearInterval(id);
  }, [playing, speed, steps.length]);

  // Live reports (this browser, or other phones via Supabase) land at the current replay hour.
  useEffect(
    () =>
      store.subscribe((r) =>
        setLive((prev) => (prev.some((x) => x.id === r.id) ? prev : [...prev, { ...r, t: tRef.current, live: true }])),
      ),
    [store],
  );

  const allReports = useMemo(() => [...(useNight ? data.night_reports : []), ...live], [useNight, live, data.night_reports]);
  const active = useMemo(() => activeReports(allReports, step.t, data), [allReports, step.t, data]);
  const spotForecasts = useMemo(
    () => Object.fromEntries(meta.spots.map((s) => [s.id, spotForecast(step, s, active, meta)])),
    [step, active, meta],
  );
  const hf = useMemo(() => houseForecast(step, house, active, meta), [step, house, active, meta]);
  const level = alertLevel(hf, meta);

  // Alert when the level for the house goes above the highest level alerted in the last
  // ALERT_HOLD_H hours, so a forecast wobbling between two levels doesn't alert every hour.
  // Scrubbing backwards resets silently.
  const history = useRef([{ t: step.t, level }]);
  useEffect(() => {
    const h = history.current;
    if (step.t < h[h.length - 1].t) {
      history.current = [{ t: step.t, level }];
      return;
    }
    const recent = h.filter((x) => x.t >= step.t - ALERT_HOLD_H);
    const recentMax = Math.max(0, ...recent.map((x) => LEVEL_RANK[x.level]));
    history.current = [...recent, { t: step.t, level }];
    if (LEVEL_RANK[level] <= recentMax) return;
    const centre = nearest(meta.relief_centres ?? [], house)?.item?.name ?? '';
    const msg = (l) =>
      alertMessage(
        {
          level,
          who: house.label || (l === 'en' ? 'Your house' : 'Rumah anda'),
          range: rangeText(meta.bands, hf.lo, hf.hi, l),
          time: timeText(hf.street, meta, l),
          conf: hf.conf,
          official: step.official,
          centre,
        },
        l,
      );
    const id = `${step.t}-${level}`;
    setToasts((ts) => [...ts.slice(-2), { id, text: msg(lang), level }]);
    sendTelegram(msg('ms')).then((r) => {
      if (r.sent) setToasts((ts) => ts.map((x) => (x.id === id ? { ...x, telegram: true } : x)));
    });
  }, [level, step.t]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveHouse = (h) => {
    setHouse(h);
    localStorage.setItem(HOUSE_KEY, JSON.stringify(h));
  };
  const onPick = useCallback(
    (p) => {
      saveHouse({ ...house, ...p });
      setPickMode(false);
    },
    [house],
  );
  const addReport = (r) => store.add({ ...r, source: 'resident' });
  const reporterUrl = `${location.origin}${location.pathname}?role=lapor`;

  return (
    <div className="app">
      <Header lang={lang} setLang={setLang}>
        <span className="muted small">
          {store.mode === 'supabase' ? '● live' : lang === 'en' ? '○ offline' : '○ luar talian'}
        </span>
      </Header>
      <SampleBanner meta={meta} lang={lang} />

      <section className="replay card">
        <button type="button" onClick={() => setPlaying(!playing)}>
          {playing ? '⏸' : '▶'}
        </button>
        <input type="range" min="0" max={steps.length - 1} value={idx} onChange={(e) => setIdx(Number(e.target.value))} />
        <div className="clock">
          <strong>{step.time.replace('T', ' ')}</strong>
          <span className="muted small">
            {meta.gauge.name.split(' (')[0]}: {step.river_m.toFixed(1)} m{' '}
            <span className={`official official-${step.official}`}>{OFFICIAL_TEXT[step.official][lang]}</span>
          </span>
        </div>
        <div className="row">
          {SPEEDS.map((s) => (
            <button type="button" key={s.ms} className={speed === s.ms ? 'chip on' : 'chip'} onClick={() => setSpeed(s.ms)}>
              {s.label}
            </button>
          ))}
          <label className="small">
            <input type="checkbox" checked={useNight} onChange={(e) => setUseNight(e.target.checked)} />{' '}
            {lang === 'en' ? 'reports from that night' : 'laporan malam itu'}
          </label>
          {live.length > 0 && (
            <button type="button" className="chip" onClick={() => setLive([])}>
              {lang === 'en' ? `clear ${live.length} live` : `padam ${live.length} langsung`}
            </button>
          )}
        </div>
      </section>

      <main className="layout">
        <div className="map-col">
          <FloodMap
            meta={meta}
            spotForecasts={spotForecasts}
            reports={active}
            house={house}
            pickMode={pickMode}
            onPick={onPick}
            lang={lang}
          />
          <Legend meta={meta} lang={lang} />
        </div>
        <div className="side-col">
          <ForecastCard f={hf} level={level} step={step} meta={meta} house={house} lang={lang} />
          <nav className="tabs">
            {[
              ['rumah', lang === 'en' ? 'House' : 'Rumah'],
              ['lapor', lang === 'en' ? 'Report' : 'Lapor'],
              ['jkkk', 'JKKK'],
              ['bukti', lang === 'en' ? 'Proof' : 'Bukti'],
            ].map(([k, label]) => (
              <button type="button" key={k} className={tab === k ? 'tab on' : 'tab'} onClick={() => setTab(k)}>
                {label}
              </button>
            ))}
          </nav>
          {tab === 'rumah' && (
            <HouseSetup house={house} meta={meta} pickMode={pickMode} setPickMode={setPickMode} onSave={saveHouse} lang={lang} />
          )}
          {tab === 'lapor' && (
            <>
              <ReportPanel meta={meta} onReport={addReport} lang={lang} />
              <p className="muted small">
                {lang === 'en' ? 'Judges can report from their phone: ' : 'Juri boleh lapor dari telefon: '}
                <a href={reporterUrl} target="_blank" rel="noreferrer">
                  {reporterUrl}
                </a>
              </p>
            </>
          )}
          {tab === 'jkkk' && <StreetList meta={meta} spotForecasts={spotForecasts} reports={active} lang={lang} />}
          {tab === 'bukti' && <ProofPanel meta={meta} step={step} spotForecasts={spotForecasts} lang={lang} />}
        </div>
      </main>

      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast level-${t.level}`} onClick={() => setToasts((ts) => ts.filter((x) => x.id !== t.id))}>
            <pre>{t.text}</pre>
            {t.telegram && <span className="small">✓ Telegram</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Legend({ meta, lang }) {
  const colours = { kering: '#9fb3a8', buku_lali: '#8ecae6', lutut: '#219ebc', pinggang: '#fb8500', dada: '#d62828', kepala: '#6a040f' };
  return (
    <div className="legend">
      {meta.bands.map((b) => (
        <span key={b.key}>
          <span className="dot" style={{ background: colours[b.key] }} />
          {lang === 'en' ? b.en : b.ms.replace('Paras ', '')}
        </span>
      ))}
      <span>💧 {lang === 'en' ? 'neighbour report' : 'laporan jiran'}</span>
    </div>
  );
}
