/*
 * Name:         tattoo.ts
 * Description:  Tattoo HTTP API. Accepts one picture and returns a transparent
 *               PNG with the background removed, plus which method was used.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  On macOS, tattoo-cutout is built. Elsewhere the ONNX model
 *                 in tattooCutoutMl.ts is used.
 * Postconditions: JSON { ok, png (base64), method, width, height }.
 * Errors:       Missing or non-image bodies throw AppError (400). Cutout
 *               failures are passed to errorHandler.
 */
import express, { Router } from 'express';
import { AppError } from '../middleware/errors.js';
import { isMacOS } from '../services/photogrammetryMac.js';
import { cutoutTattoo, looksLikeImage, tattooCliPath } from '../services/tattooCutout.js';

export const tattoo = Router();

/** Which engine this process will use. The app does not have to call this first. */
tattoo.get('/status', (_req, res) => {
  res.json({ ok: true, macOS: isMacOS(), engine: isMacOS() ? 'vision' : 'ml', cli: tattooCliPath() });
});

/** Body: { image: <base64 JPEG/PNG/HEIC/WebP> } → { ok, png, method, width, height }. */
tattoo.post('/cutout/base64', express.json({ limit: '20mb' }), async (req, res, next) => {
  try {
    const raw = req.body?.image;
    if (typeof raw !== 'string' || raw.length === 0) {
      throw new AppError(400, 'NO_IMAGE', 'Send a tattoo picture as base64 in "image".');
    }
    // Block: strip a data-URL prefix if the client sent one, then check magic bytes.
    const image = Buffer.from(raw.replace(/^data:[^,]*,/, ''), 'base64');
    if (!looksLikeImage(image)) {
      throw new AppError(400, 'BAD_IMAGE', 'That file is not a picture. Please choose a JPEG or PNG.');
    }
    const out = await cutoutTattoo(image);
    res.json({ ok: true, png: out.png.toString('base64'), method: out.method, width: out.width, height: out.height });
  } catch (e) {
    next(e);
  }
});
