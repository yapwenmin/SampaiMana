import { useEffect, useRef, useState } from 'react';
import { rangeText } from '../lib/forecast.js';
import { createFloodScene } from '../lib/scene3d.js';
import {
  Hi3DError,
  clearJob,
  freshModelUrl,
  getPasscode,
  photoToDataUri,
  proxiedModelUrl,
  savedJob,
  setPasscode,
  submitPhoto,
  waitForModel,
} from '../lib/hi3d.js';
import '../house3d.css';

const MODEL_KEY = 'sampaimana.house3d';
const DEMO_GLB = '/models/demo-house.glb'; // optional: a Hi3D model saved for offline booth demos

function loadModelChoice() {
  try {
    return JSON.parse(localStorage.getItem(MODEL_KEY)) ?? { kind: 'demo' };
  } catch {
    return { kind: 'demo' };
  }
}

/**
 * 3D view of the house with the forecast water level. The water follows the replay, so pressing
 * play shows the flood rising up the house. Water is the street's middle estimate; the orange
 * sleeve on the post is the low-high range.
 */
export default function House3D({ f, meta, house, lang }) {
  const t = (en, ms) => (lang === 'en' ? en : ms);
  const mount = useRef(null);
  const sceneRef = useRef(null);
  const pickRef = useRef(null);
  const [model, setModel] = useState(loadModelChoice);
  const [ready, setReady] = useState(0); // bumps when a model finishes loading
  const [hasDemoGlb, setHasDemoGlb] = useState(false);
  const [whatIf, setWhatIf] = useState(null); // cm above floor, or null to follow the forecast
  const [calib, setCalib] = useState(null); // null | { step: 1 } | { step: 2, bottom }
  const [photo, setPhoto] = useState(null); // { file, preview }
  const [job, setJob] = useState(() => savedJob());
  const [jobMsg, setJobMsg] = useState('');
  const [error, setError] = useState('');
  const [needPass, setNeedPass] = useState(false);
  const [pass, setPass] = useState(getPasscode);

  const floorM = ((house.steps ?? 0) * meta.step_cm) / 100;

  // Scene lifetime.
  useEffect(() => {
    const s = createFloodScene(mount.current, { onPick: (p) => pickRef.current?.(p) });
    sceneRef.current = s;
    return () => {
      s.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Is there a saved Hi3D model for offline demos? (Dev servers answer missing files with HTML.)
  useEffect(() => {
    fetch(DEMO_GLB, { method: 'HEAD' })
      .then((r) => setHasDemoGlb(r.ok && !(r.headers.get('content-type') ?? '').includes('html')))
      .catch(() => setHasDemoGlb(false));
  }, []);

  // Load the chosen house.
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;
    setError('');
    if (model.kind === 'demo') {
      s.showDemoHouse(floorM, house.steps ?? 0);
      setReady((n) => n + 1);
      return;
    }
    let cancelled = false;
    const load = async () => {
      if (!model.job) return s.showGlb(model.url, floorM, model.calib ?? null);
      // A Hi3D result: its signed link may have expired (1 hour), so get a fresh one first,
      // and if the browser can't fetch it directly (CORS), go through our server.
      let url = model.url;
      try {
        url = await freshModelUrl(model.job);
      } catch {
        /* keep the old link and try it */
      }
      if (cancelled) return undefined;
      try {
        return await s.showGlb(url, floorM, model.calib ?? null);
      } catch {
        if (cancelled) return undefined;
        return s.showGlb(proxiedModelUrl(model.job), floorM, model.calib ?? null);
      }
    };
    load()
      .then(() => !cancelled && setReady((n) => n + 1))
      .catch((e) => {
        if (cancelled) return;
        setError(t(`Could not load the 3D model: ${e.message}`, `Model 3D tidak dapat dimuatkan: ${e.message}`));
        setModel({ kind: 'demo' });
      });
    return () => {
      cancelled = true;
    };
  }, [model, floorM, house.steps]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remember Hi3D results across reloads (file uploads are blob: URLs and can't be kept).
  useEffect(() => {
    if (model.kind === 'demo' || (model.kind === 'glb' && !model.url.startsWith('blob:'))) {
      localStorage.setItem(MODEL_KEY, JSON.stringify(model));
    }
  }, [model]);

  // Water and gauge.
  const streetCm =
    whatIf === null
      ? { lo: f.street.lo, mid: f.street.mid, hi: f.street.hi }
      : { lo: whatIf + f.floorCm, mid: whatIf + f.floorCm, hi: whatIf + f.floorCm };
  const insideCm = Math.max(0, streetCm.mid - f.floorCm);
  useEffect(() => {
    const names = Object.fromEntries(meta.bands.map((b) => [b.key, lang === 'en' ? b.en : b.ms.replace('Paras ', '')]));
    names.floor = t('Floor', 'Lantai');
    const waterLabel =
      insideCm > 0
        ? t(`${Math.round(insideCm)} cm inside`, `${Math.round(insideCm)} cm dalam rumah`)
        : t(`${Math.round(streetCm.mid)} cm on the road`, `${Math.round(streetCm.mid)} cm di jalan`);
    sceneRef.current?.setFlood({ streetCm, bands: meta.bands, names, waterLabel });
  }, [streetCm.lo, streetCm.mid, streetCm.hi, insideCm, ready, lang, meta.bands]); // eslint-disable-line react-hooks/exhaustive-deps

  // Door calibration taps.
  pickRef.current = calib
    ? (p) => {
        const s = sceneRef.current;
        if (calib.step === 1) {
          s.showMarker(p);
          setCalib({ step: 2, bottom: p });
          return;
        }
        const c = s.calibrate(calib.bottom, p);
        s.showMarker(null);
        setCalib(null);
        if (c) setModel((m) => ({ ...m, calib: c }));
      }
    : null;

  // Resume a paid job after a reload instead of paying again.
  useEffect(() => {
    if (!job) return undefined;
    const ctl = new AbortController();
    setJobMsg(t('Hi3D is building your house…', 'Hi3D sedang membina rumah anda…'));
    waitForModel(job, {
      signal: ctl.signal,
      onStatus: (st, ms) => {
        const min = Math.floor(ms / 60000);
        const sec = Math.floor((ms % 60000) / 1000);
        const where = st === 'IN_QUEUE' ? t('waiting in queue', 'dalam giliran') : t('building', 'sedang dibina');
        setJobMsg(`Hi3D: ${where} · ${min}:${String(sec).padStart(2, '0')}`);
      },
    })
      .then((r) => {
        setJob(null);
        setJobMsg('');
        setPhoto(null);
        setModel({
          kind: 'glb',
          url: r.glb_url,
          source: 'hi3d',
          calib: null,
          job: { provider: job.provider, id: job.id, status_url: job.status_url, response_url: job.response_url },
        });
      })
      .catch((e) => {
        if (e.code === 'aborted') return;
        if (e.code === 'server' || e.code === 'timeout' || e.code === 'failed') clearJob();
        setJob(null);
        setJobMsg('');
        setError(`Hi3D: ${e.message}`);
      });
    return () => ctl.abort();
  }, [job]); // eslint-disable-line react-hooks/exhaustive-deps

  async function generate() {
    setError('');
    setNeedPass(false);
    try {
      setJobMsg(t('Uploading photo…', 'Memuat naik foto…'));
      const uri = await photoToDataUri(photo.file);
      setJob(await submitPhoto(uri));
    } catch (e) {
      setJobMsg('');
      if (e instanceof Hi3DError && e.code === 'passcode') setNeedPass(true);
      setError(`Hi3D: ${e.message}`);
    }
  }

  const pickPhoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) setPhoto({ file, preview: URL.createObjectURL(file) });
  };
  const pickGlb = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) setModel({ kind: 'glb', url: URL.createObjectURL(file), source: 'file', calib: null });
  };

  const headline =
    whatIf !== null
      ? t(`What if: ${Math.round(whatIf)} cm inside the house`, `Bagaimana jika: ${Math.round(whatIf)} cm dalam rumah`)
      : f.hi < 5 && f.street.hi < meta.arrival_cm
        ? t('Not expected to flood in the next 12 hours', 'Tidak dijangka banjir dalam 12 jam lagi')
        : t(`Likely ${rangeText(meta.bands, f.lo, f.hi, lang)} inside`, `Dijangka ${rangeText(meta.bands, f.lo, f.hi, lang)} di dalam rumah`);
  const isGlb = model.kind === 'glb';
  const busy = Boolean(job) || Boolean(jobMsg);

  return (
    <section className="card h3d">
      <div className="h3d-stage" ref={mount}>
        <div className="h3d-headline">
          <strong>{headline}</strong>
          <span className="small">
            {house.label || t('Your house', 'Rumah anda')} · {t('floor', 'lantai')} +{f.floorCm} cm
          </span>
        </div>
        {calib && (
          <div className="h3d-hint">
            {calib.step === 1
              ? t('Tap the BOTTOM of the front door', 'Ketik BAWAH pintu hadapan')
              : t('Now tap the TOP of the front door', 'Sekarang ketik ATAS pintu hadapan')}
            <button type="button" className="chip" onClick={() => (setCalib(null), sceneRef.current?.showMarker(null))}>
              {t('Cancel', 'Batal')}
            </button>
          </div>
        )}
        <button type="button" className="chip h3d-reset" onClick={() => sceneRef.current?.resetView()}>
          ⟲
        </button>
      </div>

      <div className="h3d-tools">
        <div className="chips">
          <button type="button" className={model.kind === 'demo' ? 'chip on' : 'chip'} onClick={() => setModel({ kind: 'demo' })}>
            🏠 {t('Sample house', 'Rumah contoh')}
          </button>
          {hasDemoGlb && (
            <button
              type="button"
              className={isGlb && model.url === DEMO_GLB ? 'chip on' : 'chip'}
              onClick={() => setModel({ kind: 'glb', url: DEMO_GLB, source: 'hi3d', calib: null })}
            >
              ✨ {t('Saved Hi3D house', 'Rumah Hi3D tersimpan')}
            </button>
          )}
          <label className={`chip file-chip${busy ? ' disabled' : ''}`}>
            📷 {t('Photo of my house → Hi3D', 'Foto rumah saya → Hi3D')}
            <input type="file" accept="image/*" capture="environment" disabled={busy} onChange={pickPhoto} hidden />
          </label>
          <label className="chip file-chip">
            📂 .glb
            <input type="file" accept=".glb,model/gltf-binary" onChange={pickGlb} hidden />
          </label>
        </div>

        {photo && !job && (
          <div className="h3d-photo">
            <img src={photo.preview} alt="" />
            <div>
              <p className="small">
                {t(
                  'Best results: the whole house, straight on, in daylight, nothing in front. One generation uses about 40 Hi3D credits (~US$0.80).',
                  'Hasil terbaik: seluruh rumah, dari depan, waktu siang, tiada halangan. Satu penjanaan guna kira-kira 40 kredit Hi3D (~US$0.80).',
                )}
              </p>
              {needPass && (
                <input
                  placeholder={t('Passcode', 'Kod laluan')}
                  value={pass}
                  onChange={(e) => (setPass(e.target.value), setPasscode(e.target.value))}
                />
              )}
              <div className="row">
                <button type="button" onClick={generate} disabled={busy}>
                  ✨ {t('Make 3D model', 'Jana model 3D')}
                </button>
                <button type="button" className="secondary" onClick={() => setPhoto(null)} disabled={busy}>
                  {t('Cancel', 'Batal')}
                </button>
              </div>
            </div>
          </div>
        )}

        {jobMsg && <p className="h3d-status">⏳ {jobMsg}</p>}
        {error && <p className="note">{error}</p>}

        {isGlb && (
          <div className="row">
            <button type="button" className="secondary" onClick={() => setCalib({ step: 1 })} disabled={Boolean(calib)}>
              📏 {model.calib ? t('Re-measure door', 'Ukur semula pintu') : t('Set size from the door', 'Tetapkan saiz dari pintu')}
            </button>
            {!model.url.startsWith('blob:') && model.url !== DEMO_GLB && (
              <a className="small" href={model.url} download="demo-house.glb" target="_blank" rel="noreferrer">
                ⬇ {t('Save .glb', 'Simpan .glb')}
              </a>
            )}
          </div>
        )}
        {isGlb && !model.calib && !calib && (
          <p className="muted small">
            {t(
              'Size is a guess until you tap the bottom and top of the front door (assumed 2.1 m).',
              'Saiz hanya anggaran sehingga anda ketik bawah dan atas pintu hadapan (dianggap 2.1 m).',
            )}
          </p>
        )}

        <label className="small h3d-whatif">
          <input type="checkbox" checked={whatIf !== null} onChange={(e) => setWhatIf(e.target.checked ? Math.max(30, Math.round(f.mid)) : null)} />{' '}
          {t('Try another level', 'Cuba paras lain')}
          {whatIf !== null && (
            <input type="range" min="0" max="200" step="5" value={whatIf} onChange={(e) => setWhatIf(Number(e.target.value))} />
          )}
        </label>
        <p className="muted small">
          {t(
            'Water is drawn at the middle estimate; the orange band on the post is the likely range. Marks are body heights from the floor.',
            'Air dilukis pada anggaran tengah; jalur oren pada tiang ialah julat yang mungkin. Tanda ialah paras badan dari lantai.',
          )}
        </p>
      </div>
    </section>
  );
}
