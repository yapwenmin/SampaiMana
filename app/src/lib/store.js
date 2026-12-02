// Neighbour reports. With Supabase configured, reports sync between phones (judge's phone to
// booth screen). Without it, they sync between tabs of the same browser, which is enough to
// rehearse offline.

const KEY = 'sampaimana.reports';
const CHANNEL = 'sampaimana-reports';

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

function localStore() {
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL) : null;
  const listeners = new Set();
  const read = () => JSON.parse(localStorage.getItem(KEY) || '[]');
  bc?.addEventListener('message', (e) => listeners.forEach((l) => l(e.data)));
  return {
    mode: 'local',
    async list() {
      return read();
    },
    async add(report) {
      const r = { id: newId(), created_at: new Date().toISOString(), ...report };
      localStorage.setItem(KEY, JSON.stringify([...read(), r].slice(-200)));
      bc?.postMessage(r);
      listeners.forEach((l) => l(r));
      return r;
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async clear() {
      localStorage.removeItem(KEY);
    },
  };
}

async function supabaseStore(url, key) {
  const { createClient } = await import('@supabase/supabase-js');
  const db = createClient(url, key);
  const listeners = new Set();
  db.channel(CHANNEL)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'reports' }, (p) =>
      listeners.forEach((l) => l(p.new)),
    )
    .subscribe();
  return {
    mode: 'supabase',
    async list() {
      const since = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
      const { data, error } = await db.from('reports').select('*').gte('created_at', since).order('created_at');
      if (error) throw error;
      return data;
    },
    async add(report) {
      const { data, error } = await db.from('reports').insert(report).select().single();
      if (error) throw error;
      return data; // also arrives through the subscription
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async clear() {},
  };
}

export async function createStore() {
  // trim(): values pasted into hosting dashboards or piped in from a shell often carry a
  // trailing newline, which silently breaks the connection.
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (url && key) {
    try {
      return await supabaseStore(url, key);
    } catch (e) {
      console.warn('Supabase unavailable, using local reports', e);
    }
  }
  return localStore();
}
