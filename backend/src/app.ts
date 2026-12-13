/*
 * Name:         app.ts
 * Description:  Builds the Express app: health, scan routes, tattoo routes,
 *               and the static Three.js viewer used by the phone and the browser.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-06  /viewer static files and /api/tattoo.
 *               2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  allowedOrigins is the Expo web origin list from index.ts.
 *                 viewer/dist exists after npm run build:viewer (predev does this).
 * Postconditions: Returns an app that has not started listening yet.
 * Errors:       Route errors are passed to errorHandler, which is registered last.
 */
import cors from 'cors';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { errorHandler } from './middleware/errors.js';
import { scan } from './routes/scan.js';
import { tattoo } from './routes/tattoo.js';

const viewerPublic = fileURLToPath(new URL('../viewer/public', import.meta.url));
const viewerDist = fileURLToPath(new URL('../viewer/dist', import.meta.url));

/** Wire middleware and routes. Caller starts the HTTP server. */
export function createApp(allowedOrigins: string[]) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: allowedOrigins }));
  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/scan', scan);
  app.use('/api/tattoo', tattoo);
  // Block: WebView (iOS/Android) and iframe (web) both load this page.
  // public/index.html plus the built viewer.js. maxAge 0 so a rebuild is visible.
  app.use('/viewer', express.static(viewerPublic), express.static(viewerDist, { maxAge: 0 }));
  app.use(errorHandler);
  return app;
}
