/*
 * Name:         tattoo.test.ts
 * Description:  Checks tattoo validation and the "already transparent" cutout
 *               path. The macOS cases that need the Swift CLI are skipped here.
 *               Also checks that /viewer/ serves the page shell.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue and a summary on each case.
 * Preconditions:  sharp is installed for the transparency fixture. On macOS the
 *                 decode and alpha cases return early because they need the CLI.
 * Postconditions: No tattoo files are saved on disk.
 * Errors:       A failed expect fails the vitest case.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { looksLikeImage } from '../src/services/tattooCutout.js';

const app = createApp(['http://localhost:8081']);

describe('tattoo service', () => {
  // Block: status reports which engine this OS will use.
  it('status', async () => {
    const body = (await request(app).get('/api/tattoo/status')).body;
    expect(body.ok).toBe(true);
    expect(typeof body.cli).toBe('string');
  });

  // Block: an empty body is a client error, not a cutout attempt.
  it('cutout requires an image', async () => {
    const r = await request(app).post('/api/tattoo/cutout/base64').send({});
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('NO_IMAGE');
  });

  // Block: magic-byte check rejects text before any decoder runs.
  it('cutout rejects non-images', async () => {
    const r = await request(app)
      .post('/api/tattoo/cutout/base64')
      .send({ image: Buffer.from('hello, this is definitely not a picture').toString('base64') });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('BAD_IMAGE');
  });

  // Block: a PNG header that is not a full image must fail the decoder.
  it('rejects pictures that cannot be decoded', async () => {
    if (process.platform === 'darwin') return; // macOS path needs the Swift CLI
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'); // truncated PNG header
    const r = await request(app).post('/api/tattoo/cutout/base64').send({ image: png.toString('base64') });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('BAD_IMAGE');
  });

  // Block: existing transparency is kept and cropped, without the ML model.
  it('keeps existing transparency without running the model', async () => {
    if (process.platform === 'darwin') return;
    const sharp = (await import('sharp')).default;
    // 64x64 transparent canvas with a 20x10 opaque red bar.
    const bar = await sharp({ create: { width: 20, height: 10, channels: 4, background: '#ff0000ff' } }).png().toBuffer();
    const img = await sharp({ create: { width: 64, height: 64, channels: 4, background: '#00000000' } })
      .composite([{ input: bar, left: 22, top: 27 }])
      .png()
      .toBuffer();
    const r = await request(app).post('/api/tattoo/cutout/base64').send({ image: img.toString('base64') });
    expect(r.status).toBe(200);
    expect(r.body.method).toBe('alpha');
    expect([r.body.width, r.body.height]).toEqual([28, 18]); // cropped + 4px padding
  });

  // Block: JPEG magic bytes pass; plain text does not.
  it('sniffs image types', () => {
    expect(looksLikeImage(Buffer.from('ffd8ffe000104a4649460001', 'hex'))).toBe(true);
    expect(looksLikeImage(Buffer.from('not an image at all'))).toBe(false);
  });
});

describe('viewer', () => {
  // Block: the static page that the WebView and iframe load is being served.
  it('serves the viewer page', async () => {
    const r = await request(app).get('/viewer/');
    expect(r.status).toBe(200);
    expect(r.text).toContain('viewer.js');
  });
});
