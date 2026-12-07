import cors from 'cors';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { errorHandler } from './middleware/errors.js';
import { scan } from './routes/scan.js';
import { tattoo } from './routes/tattoo.js';

const viewerPublic = fileURLToPath(new URL('../viewer/public', import.meta.url));
const viewerDist = fileURLToPath(new URL('../viewer/dist', import.meta.url));

export function createApp(allowedOrigins: string[]) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: allowedOrigins }));
  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/scan', scan);
  app.use('/api/tattoo', tattoo);
  // Shared Three.js scan viewer (WebView on iOS/Android, iframe on web). Build: npm run build:viewer
  app.use('/viewer', express.static(viewerPublic), express.static(viewerDist, { maxAge: 0 }));
  app.use(errorHandler);
  return app;
}
