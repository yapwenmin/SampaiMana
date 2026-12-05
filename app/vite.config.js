import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Runs the Vercel functions in api/ under `npm run dev`, so /api/hi3d and /api/alert work locally.
// Server-side keys (FAL_KEY, TELEGRAM_BOT_TOKEN, ...) are read from .env.local; none of them
// reach the browser, because only VITE_ variables are bundled.
function vercelApiInDev() {
  return {
    name: 'vercel-api-in-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://localhost');
        const m = url.pathname.match(/^\/api\/([a-z0-9-]+)$/);
        if (!m) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${m[1]}.js`);
          let raw = '';
          for await (const chunk of req) raw += chunk;
          req.body = raw && req.headers['content-type']?.includes('json') ? JSON.parse(raw) : raw;
          req.query = Object.fromEntries(url.searchParams);
          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (obj) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(obj));
          };
          res.send = (text) => res.end(String(text));
          await mod.default(req, res);
        } catch (e) {
          if (String(e).includes('Failed to load url')) return next();
          res.statusCode = 500;
          res.end(String(e));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    plugins: [react(), vercelApiInDev()],
  };
});
