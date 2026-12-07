/*
 * Tattoo routes: upload a tattoo picture, get back a transparent PNG with the background removed.
 */
import express, { Router } from 'express';
import { AppError } from '../middleware/errors.js';
import { isMacOS } from '../services/photogrammetryMac.js';
import { cutoutTattoo, looksLikeImage, tattooCliPath } from '../services/tattooCutout.js';

export const tattoo = Router();

tattoo.get('/status', (_req, res) => {
  res.json({ ok: true, macOS: isMacOS(), engine: isMacOS() ? 'vision' : 'ml', cli: tattooCliPath() });
});

/** Body: { image: <base64 JPEG/PNG/HEIC/WebP> } → { ok, png: <base64 PNG>, method, width, height } */
tattoo.post('/cutout/base64', express.json({ limit: '20mb' }), async (req, res, next) => {
  try {
    const raw = req.body?.image;
    if (typeof raw !== 'string' || raw.length === 0) {
      throw new AppError(400, 'NO_IMAGE', 'Send a tattoo picture as base64 in "image".');
    }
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
