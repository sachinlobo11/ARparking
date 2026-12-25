/**
 * ARCore Metal Bar Studio — Express backend.
 *
 * Serves the Vite-built React frontend in production and proxies the Vite dev
 * server during development. Also exposes a server-side Gemini proxy so the
 * GEMINI_API_KEY never reaches the browser (SERVER_SIDE_GEMINI_API capability).
 */

import express from 'express';
import { createServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const IS_DEV = process.env.NODE_ENV !== 'production';

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ar-metal-bar-studio', env: IS_DEV ? 'dev' : 'prod' });
});

// ---------------------------------------------------------------------------
// Server-side Gemini proxy (SERVER_SIDE_GEMINI_API capability).
// The API key stays on the server; the browser only calls /api/gemini/*.
// ---------------------------------------------------------------------------
app.post('/api/gemini/generate', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
  }

  const { contents, model = 'gemini-1.5-flash-latest', ...opts } = req.body || {};
  if (!contents) {
    return res.status(400).json({ error: 'contents is required' });
  }

  try {
    const { GoogleGenerativeAI } = await import('@google/genai');
    const genAI = new GoogleGenerativeAI(apiKey);
    const modelInstance = genAI.getGenerativeModel({ model, ...opts });
    const result = await modelInstance.generateContent(contents);
    const response = await result.response;
    res.json({ text: response.text(), candidates: response.candidates });
  } catch (err) {
    console.error('Gemini proxy error:', err);
    res.status(500).json({ error: 'Gemini request failed' });
  }
});

// ---------------------------------------------------------------------------
// Serve the frontend.
// ---------------------------------------------------------------------------
const distDir = path.resolve(__dirname, 'dist');
const indexHtml = path.resolve(distDir, 'index.html');

if (IS_DEV) {
  // In development, proxy to the Vite dev server so HMR works.
  app.use((req, res, next) => {
    // Only proxy non-API requests to Vite.
    if (req.path.startsWith('/api/')) {
      return next();
    }
    // Let Vite handle everything else in dev via its middleware below.
    return next();
  });

  // Lazily start Vite dev server as middleware.
  let vite;
  app.use((req, res, next) => {
    if (!vite) {
      import('vite')
        .then(({ createServer }) => {
          createServer({
            server: { middlewareMode: true, port: 5173 },
            configFile: path.resolve(__dirname, 'vite.config.ts'),
          }).then((v) => {
            vite = v;
            app.use(vite.middlewares);
            next();
          });
        })
        .catch((err) => {
          console.error('Failed to start Vite dev server:', err);
          res.status(500).send('Vite dev server unavailable');
        });
    } else {
      next();
    }
  });
} else {
  // Production: serve static files from dist/.
  if (!fs.existsSync(indexHtml)) {
    // dist not built yet — return a helpful message instead of crashing.
    app.get('*', (_req, res) => {
      res.status(503).send(
        'Frontend not built. Run `npm run build` to generate dist/, then restart.',
      );
    });
  } else {
    app.use(express.static(distDir, { index: false }));
    // SPA fallback: serve index.html for any non-API, non-asset route.
    app.get('*', (_req, res) => {
      res.sendFile(indexHtml);
    });
  }
}

const server = createServer(app);
server.listen(PORT, () => {
  console.log(`AR Metal Bar Studio backend listening on http://localhost:${PORT} (${IS_DEV ? 'dev' : 'prod'})`);
});

export default app;
