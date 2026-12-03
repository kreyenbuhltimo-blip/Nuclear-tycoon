import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { BUNDLED_CAD_CATALOG, parseExternalModelUrl } from './src/three/modelCatalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_REMOTE_BYTES = 25 * 1024 * 1024; // 25 MB limit for 3D CAD assets
const FETCH_TIMEOUT_MS = 12_000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/models/catalog', (_req, res) => {
    res.json({ items: BUNDLED_CAD_CATALOG });
  });

  app.get('/api/models/fetch-remote', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const parsed = parseExternalModelUrl(rawUrl);

    if (parsed.kind !== 'direct_file') {
      res.status(400).json({ error: parsed.reason ?? 'Nicht unterstützte Modell-URL.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const upstream = await fetch(parsed.normalizedUrl, {
        method: 'GET',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Accept: 'application/octet-stream,model/stl,model/gltf-binary,*/*',
        },
      });

      if (!upstream.ok) {
        res.status(502).json({
          error: `Externer Modellserver antwortete mit HTTP ${upstream.status}.`,
        });
        return;
      }

      const contentLenHeader = upstream.headers.get('content-length');
      if (contentLenHeader && Number(contentLenHeader) > MAX_REMOTE_BYTES) {
        res.status(413).json({ error: 'Modelldatei überschreitet das 25-MB-Limit.' });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > MAX_REMOTE_BYTES) {
        res.status(413).json({ error: 'Modelldatei überschreitet das 25-MB-Limit.' });
        return;
      }

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(Buffer.from(arrayBuf));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Download fehlgeschlagen';
      res.status(502).json({ error: `Fehler beim Laden der Modelldatei: ${message}` });
    } finally {
      clearTimeout(timer);
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.join(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Nuclear Reactor Tycoon server running on http://0.0.0.0:${port}`);
  });
}

startServer();
