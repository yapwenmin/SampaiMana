import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FloodMap from './components/FloodMap.jsx';
import ForecastCard from './components/ForecastCard.jsx';
import HouseSetup from './components/HouseSetup.jsx';
import ProofPanel from './components/ProofPanel.jsx';
import ReportPanel from './components/ReportPanel.jsx';
import StreetList from './components/StreetList.jsx';
import Waterline from './components/Waterline.jsx';

// Water at the bottom of the screen rises with the house's alert level, so the whole
// interface "feels" the forecast. Share of the water canvas's height.
const WATER_LEVEL = { pantau: 0.14, bersedia: 0.3, pindah: 0.52 };

// three.js is large: load the 3D view only when someone opens it.
const House3D = lazy(() => import('./components/House3D.jsx'));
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

// One link for everyone. Phones get a resident layout (my house, report buttons, map);
// big screens get the full booth dashboard. ?role=lapor (old QR codes) forces the phone layout.
const forcePhone = new URLSearchParams(location.search).get('role') === 'lapor';
const PHONE_QUERY = '(max-width: 760px)';

function useIsPhone() {
  const [phone, setPhone] = useState(() => forcePhone || window.matchMedia(PHONE_QUERY).matches);
  useEffect(() => {
    if (forcePhone) return undefined;
    const mq = window.matchMedia(PHONE_QUERY);
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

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

function Dashboard({ data, store, lang, setLang }) {
  const { meta, steps } = data;
  const phone = useIsPhone();
  const [idx, setIdx] = useState(() => Math.max(0, steps.findIndex((s) => s.official !== 'normal') - 2));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(SPEEDS[0].ms);
  const [useNight, setUseNight] = useState(true);
  const [live, setLive] = useState([]);
  const [house, setHouse] = useState(() => loadHouse(meta));
  const [pickMode, setPickMode] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [tab, setTab] = useState('rumah');
  const [view, setView] = useState(() => (new URLSearchParams(location.search).get('view') === '3d' ? '3d' : 'map'));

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
  const addReport = (r) => store.add({ ...r, source: phone ? 'judge' : 'resident' });
  const appUrl = `${location.origin}${location.pathname}`;

  const viewSwitch = (
    <div className="view-switch">
      <button type="button" className={view === 'map' ? 'chip on' : 'chip'} onClick={() => setView('map')}>
        🗺 {lang === 'en' ? 'Map' : 'Peta'}
      </button>
      <button type="button" className={view === '3d' ? 'chip on' : 'chip'} onClick={() => setView('3d')}>
        🏠 {lang === 'en' ? 'My house in 3D' : 'Rumah saya 3D'}
      </button>
    </div>
  );
  const map = view === '3d' ? (
    <div className="map-col">
      {viewSwitch}
      <Suspense fallback={<div className="card" style={{ padding: 40, textAlign: "center" }}>{lang === 'en' ? 'Loading 3D…' : 'Memuatkan 3D…'}</div>}>
        <House3D f={hf} meta={meta} house={house} lang={lang} />
      </Suspense>
    </div>
  ) : (
    <div className="map-col">
      {viewSwitch}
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
  );
  const forecast = <ForecastCard f={hf} level={level} step={step} meta={meta} house={house} lang={lang} />;
  const tabs = [
    ['rumah', lang === 'en' ? 'House' : 'Rumah'],
    ...(phone ? [] : [['lapor', lang === 'en' ? 'Report' : 'Lapor']]),
    ['jkkk', 'JKKK'],
    ['bukti', lang === 'en' ? 'Proof' : 'Bukti'],
  ];
  // The Report tab doesn't exist on phones (the buttons are always shown there).
  useEffect(() => {
    if (phone && tab === 'lapor') setTab('rumah');
  }, [phone, tab]);

  const tabPanel = (
    <>
      <nav className="tabs">
        {tabs.map(([k, label]) => (
          <button type="button" key={k} className={tab === k ? 'tab on' : 'tab'} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </nav>
      {tab === 'rumah' && (
        <HouseSetup
          house={house}
          meta={meta}
          pickMode={pickMode}
          setPickMode={(on) => {
            if (on) setView('map');
            setPickMode(on);
          }}
          onSave={saveHouse}
          lang={lang}
        />
      )}
      {tab === 'lapor' && !phone && (
        <>
          <ReportPanel meta={meta} onReport={addReport} lang={lang} />
          <p className="muted small">
            {lang === 'en'
              ? 'Judges can open the same link on their phone; it shows big report buttons there: '
              : 'Juri boleh buka pautan yang sama di telefon; butang lapor besar akan dipaparkan: '}
            <a href={appUrl} target="_blank" rel="noreferrer">
              {appUrl}
            </a>
          </p>
        </>
      )}
      {tab === 'jkkk' && <StreetList meta={meta} spotForecasts={spotForecasts} reports={active} lang={lang} />}
      {tab === 'bukti' && <ProofPanel meta={meta} step={step} spotForecasts={spotForecasts} lang={lang} />}
    </>
  );

  return (
    <div className={phone ? 'app phone' : 'app'} data-level={level}>
      <Waterline level={WATER_LEVEL[level]} className="app-water" height="34vh" />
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
        {!phone && (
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
        )}
      </section>

      {phone ? (
        <main>
          {forecast}
          <ReportPanel meta={meta} onReport={addReport} lang={lang} big />
          {map}
          {tabPanel}
        </main>
      ) : (
        <main className="layout">
          {map}
          <div className="side-col">
            {forecast}
            {tabPanel}
          </div>
        </main>
      )}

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
