// Browser side of /api/hi3d: photo -> Hi3D job -> GLB url.
// The pending job is saved, so a reload resumes the same (paid) job instead of starting another.

const JOB_KEY = 'sampaimana.hi3dJob';
const PASS_KEY = 'sampaimana.hi3dPass';
const POLL_MS = 5000;
const GIVE_UP_MS = 30 * 60 * 1000;
const MAX_SIDE = 1280;

export const savedJob = () => {
  try {
    return JSON.parse(localStorage.getItem(JOB_KEY));
  } catch {
    return null;
  }
};
export const clearJob = () => localStorage.removeItem(JOB_KEY);
export const getPasscode = () => localStorage.getItem(PASS_KEY) ?? '';
export const setPasscode = (p) => localStorage.setItem(PASS_KEY, p);

export class Hi3DError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

/** Shrinks a photo to a JPEG data URI (keeps the upload well under Vercel's 4.5 MB limit). */
export async function photoToDataUri(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.88);
}

async function call(url, opts = {}) {
  const r = await fetch(url, {
    ...opts,
    headers: { 'Content-Type': 'application/json', 'x-passcode': getPasscode(), ...(opts.headers ?? {}) },
  });
  const body = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Hi3DError(body.error ?? 'Wrong passcode', 'passcode');
  if (r.status === 503) throw new Hi3DError(body.error ?? 'Hi3D not configured', 'config');
  if (r.status === 404) throw new Hi3DError('No /api/hi3d here (run npm run dev or deploy to Vercel)', 'config');
  if (!r.ok) throw new Hi3DError(body.error ?? `Error ${r.status}`, 'server');
  return body;
}

export async function submitPhoto(dataUri) {
  const job = await call('/api/hi3d', { method: 'POST', body: JSON.stringify({ image: dataUri }) });
  const saved = { ...job, started: Date.now() };
  localStorage.setItem(JOB_KEY, JSON.stringify(saved));
  return saved;
}

const jobQuery = (job, extra = {}) =>
  new URLSearchParams(
    Object.fromEntries(
      Object.entries({ provider: job.provider, id: job.id, status_url: job.status_url, response_url: job.response_url, ...extra }).filter(
        ([, v]) => v != null,
      ),
    ),
  );

/** Hi3D's file links last one hour: ask again for a fresh one when loading a saved model. */
export async function freshModelUrl(job) {
  const s = await call(`/api/hi3d?${jobQuery(job)}`);
  if (s.status !== 'COMPLETED') throw new Hi3DError(s.error ?? `Model not ready (${s.status})`, 'server');
  return s.glb_url;
}

/** Same model, passed through our server (for when the browser blocks the direct link). */
export const proxiedModelUrl = (job) => `/api/hi3d?${jobQuery(job, { download: 1, pass: getPasscode() || null })}`;

/** Polls until the model is ready. onStatus gets the status (IN_QUEUE, IN_PROGRESS) and elapsed ms. */
export async function waitForModel(job, { onStatus, signal } = {}) {
  const qs = jobQuery(job);
  for (;;) {
    if (signal?.aborted) throw new Hi3DError('Stopped', 'aborted');
    if (Date.now() - job.started > GIVE_UP_MS) {
      clearJob();
      throw new Hi3DError('Hi3D took over 30 minutes; giving up', 'timeout');
    }
    const s = await call(`/api/hi3d?${qs}`);
    if (s.status === 'COMPLETED') {
      clearJob();
      return s;
    }
    if (s.status === 'FAILED') {
      clearJob();
      throw new Hi3DError(s.error ?? 'Hi3D could not build this model', 'failed');
    }
    onStatus?.(s.status, Date.now() - job.started);
    await new Promise((res) => setTimeout(res, POLL_MS));
  }
}
