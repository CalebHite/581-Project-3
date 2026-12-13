/*
 * Name:         scan.test.ts
 * Description:  Checks the scan routes that do not need a real Photogrammetry run:
 *               health, status, and the "not enough photos" rejection.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-13  Full prologue and a summary on each case.
 * Preconditions:  createApp does not open a port. supertest drives it in process.
 * Postconditions: No model files are written.
 * Errors:       A failed expect fails the vitest case.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const app = createApp(['http://localhost:8081']);

describe('scan service', () => {
  // Block: the process is up and the error handler is not in the way.
  it('health', async () => {
    expect((await request(app).get('/health')).body.ok).toBe(true);
  });

  // Block: status is safe to call before the Swift CLI exists.
  it('status', async () => {
    const body = (await request(app).get('/api/scan/status')).body;
    expect(body.ok).toBe(true);
    expect(body.minPhotos).toBeGreaterThanOrEqual(10);
    expect(typeof body.cli).toBe('string');
  });

  // Block: an empty set must not start Photogrammetry.
  it('reconstruct requires photos', async () => {
    const r = await request(app).post('/api/scan/reconstruct/base64').send({ images: [] });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('NO_PHOTOS');
  });
});
