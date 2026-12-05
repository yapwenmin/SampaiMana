// Vercel serverless function: turns one house photo into a 3D model with Hi3D.
//
// Two ways to reach Hi3D (the first one configured wins):
//   1. Hi3D's own API (docs.hi3d.ai), on your Hi3D account's credits:
//        HI3D_ACCESS_KEY + HI3D_SECRET_KEY  (Hi3D API Console -> API keys)
//      v3.0 2048quality with texture, no PBR = 40 credits, about US$0.80.
//   2. fal.ai's hosted Hi3D:  FAL_KEY  (about US$2 a model)
// Keys are server-side only: app/.env.local for `npm run dev`, Vercel env for the live app.
// Set HI3D_PASSCODE so that only people who know it can spend credits.
//
// POST /api/hi3d                  { image: "data:image/jpeg;base64,..." } -> job { provider, id, ... }
// GET  /api/hi3d?provider=..&id=..                                     -> { status, glb_url? }
// GET  /api/hi3d?provider=hi3d&id=..&download=1                        -> the GLB itself (CORS fallback)

const MAX_IMAGE_CHARS = 4_000_000; // ~3 MB of JPEG; Vercel's body limit is 4.5 MB

// ---------- Hi3D direct ----------

const HI3D = 'https://api.hitem3d.ai/open-api/v1';
const TOKEN_TTL_MS = 20 * 60 * 1000; // lifetime isn't documented; refresh often and retry once on auth errors
let cachedToken = null;

async function hi3dToken(force = false) {
  if (!force && cachedToken && Date.now() - cachedToken.at < TOKEN_TTL_MS) return cachedToken.value;
  const basic = Buffer.from(`${process.env.HI3D_ACCESS_KEY}:${process.env.HI3D_SECRET_KEY}`).toString('base64');
  const r = await fetch(`${HI3D}/auth/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
  });
  const body = await r.json().catch(() => ({}));
  const token = body?.data?.accessToken;
  if (!r.ok || body.code !== 200 || !token) throw new Error(`Hi3D login failed: ${body.msg ?? body.message ?? r.status}`);
  cachedToken = { value: token, at: Date.now() };
  return token;
}

/** Calls Hi3D with a bearer token; on an auth-looking failure, gets a new token and retries once. */
async function hi3dCall(path, init = {}) {
  for (const force of [false, true]) {
    const token = await hi3dToken(force);
    const r = await fetch(`${HI3D}${path}`, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
    const body = await r.json().catch(() => ({}));
    if ((r.status === 401 || r.status === 403) && !force) continue;
    return { ok: r.ok, status: r.status, body };
  }
  throw new Error('unreachable');
}

function dataUriToBlob(uri) {
  const [head, b64] = uri.split(',');
  const type = head.match(/^data:([^;]+)/)?.[1] ?? 'image/jpeg';
  return new Blob([Buffer.from(b64, 'base64')], { type });
}

const HI3D_ERRORS = {
  30010000: 'Not enough Hi3D credits on the account',
  40010000: 'Hi3D access key or secret key is wrong',
  5001001: 'Hi3D could not build a model from this photo (credits refunded). Try a clearer, straight-on photo.',
};

async function hi3dSubmit(image) {
  const form = new FormData();
  form.append('request_type', '3'); // geometry + texture
  form.append('model', 'hi3dv3.0');
  form.append('resolution', '2048quality'); // 2048master is 145 credits and much slower
  form.append('face', '300000'); // light enough to spin smoothly on a phone (min 100000)
  form.append('format', '2'); // glb
  form.append('pbr', '0'); // saves 5 credits; the viewer doesn't need PBR maps
  form.append('rmbg', '1'); // remove the photo background (trees, cars, sky)
  form.append('images', dataUriToBlob(image), 'house.jpg');
  const { ok, body } = await hi3dCall('/submit-task', { method: 'POST', body: form });
  const id = body?.data?.task_id;
  if (!ok || body.code !== 200 || !id) throw new Error(HI3D_ERRORS[body.code] ?? `Hi3D: ${body.msg ?? 'submit failed'} (${body.code})`);
  return { provider: 'hi3d', id };
}

async function hi3dQuery(id) {
  const { ok, body } = await hi3dCall(`/query-task?task_id=${encodeURIComponent(id)}`);
  if (body.code === 5001001) return { status: 'FAILED', error: HI3D_ERRORS[5001001] };
  if (!ok || body.code !== 200) throw new Error(HI3D_ERRORS[body.code] ?? `Hi3D: ${body.msg ?? 'query failed'} (${body.code})`);
  const d = body.data ?? {};
  const map = { created: 'IN_QUEUE', queueing: 'IN_QUEUE', processing: 'IN_PROGRESS', success: 'COMPLETED', failed: 'FAILED' };
  const status = map[d.state] ?? 'UNKNOWN';
  // The file link is signed and lasts one hour; querying the same task again gives a fresh one.
  if (status === 'COMPLETED') return { status, glb_url: d.url, thumbnail_url: d.cover_url ?? null, credits: d.credits_consumed ?? null };
  return status === 'FAILED' ? { status, error: HI3D_ERRORS[5001001] } : { status };
}

// ---------- fal.ai (backup) ----------

const FAL_MODEL = 'hitem3d/hi3d/v3.0/image-to-3d';
const FAL_QUEUE = 'https://queue.fal.run/';
const isFalQueueUrl = (u) => typeof u === 'string' && u.startsWith(FAL_QUEUE) && !u.includes('..');
const falHeaders = () => ({ Authorization: `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' });

async function falSubmit(image) {
  const r = await fetch(FAL_QUEUE + FAL_MODEL, {
    method: 'POST',
    headers: falHeaders(),
    body: JSON.stringify({ image_url: image, resolution: '2048quality', face_count: 300000, enable_texture: true, enable_pbr: false, export_format: 'glb' }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.detail ?? `fal error ${r.status}`);
  return { provider: 'fal', id: body.request_id, status_url: body.status_url, response_url: body.response_url };
}

async function falQuery(statusUrl, responseUrl) {
  if (!isFalQueueUrl(statusUrl) || !isFalQueueUrl(responseUrl)) throw new Error('Bad job URLs');
  const s = await fetch(statusUrl, { headers: falHeaders() });
  const st = await s.json().catch(() => ({}));
  if (!s.ok) throw new Error(`fal status error ${s.status}`);
  if (st.status !== 'COMPLETED') return { status: st.status ?? 'UNKNOWN' };
  const r = await fetch(responseUrl, { headers: falHeaders() });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.model_mesh?.url) return { status: 'FAILED', error: out.detail ?? 'Hi3D returned no model' };
  return { status: 'COMPLETED', glb_url: out.model_mesh.url, thumbnail_url: out.thumbnail?.url ?? null };
}

// ---------- handler ----------

const hasHi3d = () => Boolean(process.env.HI3D_ACCESS_KEY && process.env.HI3D_SECRET_KEY);
const hasFal = () => Boolean(process.env.FAL_KEY);

export default async function handler(req, res) {
  if (!hasHi3d() && !hasFal()) {
    return res.status(503).json({ error: 'Hi3D not configured: set HI3D_ACCESS_KEY and HI3D_SECRET_KEY (or FAL_KEY)' });
  }
  const pass = process.env.HI3D_PASSCODE;
  // The GLB download can't send headers (the 3D loader fetches it), so it may carry ?pass= instead.
  if (pass && (req.headers['x-passcode'] ?? req.query?.pass) !== pass) return res.status(401).json({ error: 'Wrong passcode' });

  try {
    if (req.method === 'POST') {
      const image = req.body?.image;
      if (typeof image !== 'string' || !image.startsWith('data:image/') || image.length > MAX_IMAGE_CHARS) {
        return res.status(400).json({ error: 'Send one JPEG/PNG/WebP image as a data URI, under 3 MB' });
      }
      const job = hasHi3d() ? await hi3dSubmit(image) : await falSubmit(image);
      return res.status(200).json(job);
    }

    if (req.method === 'GET') {
      const q = req.query ?? {};
      if (q.provider === 'hi3d') {
        if (!hasHi3d()) return res.status(503).json({ error: 'Hi3D keys not set' });
        if (typeof q.id !== 'string' || !/^[\w-]{1,128}$/.test(q.id)) return res.status(400).json({ error: 'Bad task id' });
        const s = await hi3dQuery(q.id);
        if (!q.download) return res.status(200).json(s);
        // Fallback for browsers blocked by CORS: pass the GLB through. Only the URL Hi3D itself
        // returned for this task is fetched. Large models may exceed Vercel's response limit.
        if (s.status !== 'COMPLETED') return res.status(409).json(s);
        const f = await fetch(s.glb_url);
        if (!f.ok) return res.status(502).json({ error: `Download failed (${f.status})` });
        res.setHeader('Content-Type', 'model/gltf-binary');
        return res.end(Buffer.from(await f.arrayBuffer()));
      }
      if (q.provider === 'fal' || q.status_url) {
        if (!hasFal()) return res.status(503).json({ error: 'FAL_KEY not set' });
        return res.status(200).json(await falQuery(q.status_url, q.response_url));
      }
      return res.status(400).json({ error: 'Unknown job' });
    }

    return res.status(405).json({ error: 'GET or POST only' });
  } catch (e) {
    return res.status(502).json({ error: String(e.message ?? e) });
  }
}
