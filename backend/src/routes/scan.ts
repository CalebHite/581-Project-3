/*
 * Name:         scan.ts
 * Description:  Person-scan HTTP API. Accepts a photo set, runs Apple
 *               Photogrammetry on macOS, and serves the finished USDZ.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  Photogrammetry CLI is built for reconstruct routes.
 *                 Status works even when the CLI is missing.
 * Postconditions: A successful build returns modelId and a relative modelUrl.
 *                 GET of that URL streams the USDZ from ~/.styleview/models.
 * Errors:       Too few photos is 400 NO_PHOTOS. CLI failures go to errorHandler.
 *               A missing model file is 404.
 */
import express, { Router } from 'express';
import { createReadStream } from 'node:fs';
import { uploadScan } from '../middleware/uploadScan.js';
import {
  buildPhotogrammetryModel,
  buildPhotogrammetryModelFromBuffers,
  isMacOS,
  modelExists,
  photogrammetryCliPath,
} from '../services/photogrammetryMac.js';

export const scan = Router();

/** Tell the app whether this machine can reconstruct, and how many photos to take. */
scan.get('/status', (_req, res) => {
  res.json({
    ok: true,
    macOS: isMacOS(),
    cli: photogrammetryCliPath(),
    minPhotos: 10,
    recommendedPhotos: 24,
  });
});

/**
 * Phone upload. React Native FormData file parts are unreliable, so the app
 * sends base64 JPEGs in JSON instead.
 */
scan.post('/reconstruct/base64', express.json({ limit: '120mb' }), async (req, res, next) => {
  try {
    const images = req.body?.images;
    // Block: Photogrammetry needs a walk around the person, not one snapshot.
    if (!Array.isArray(images) || images.length < 10) {
      return res.status(400).json({
        ok: false,
        code: 'NO_PHOTOS',
        message: 'Need at least 10 base64 JPEG strings in images[].',
      });
    }
    const buffers = images.map((s: string) => Buffer.from(s, 'base64'));
    const { id } = await buildPhotogrammetryModelFromBuffers(buffers);
    res.json({ ok: true, modelId: id, modelUrl: `/api/scan/models/${id}.usdz` });
  } catch (e) {
    next(e);
  }
});

/** Browser upload. Multipart field name is "photos", up to 48 images. */
scan.post('/reconstruct', uploadScan.array('photos', 48), async (req, res, next) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;
    if (!files?.length) {
      return res.status(400).json({ ok: false, code: 'NO_PHOTOS', message: 'No photos uploaded.' });
    }
    const { id } = await buildPhotogrammetryModel(files);
    res.json({
      ok: true,
      modelId: id,
      modelUrl: `/api/scan/models/${id}.usdz`,
    });
  } catch (e) {
    next(e);
  }
});

/** Stream one saved model. The id in the URL must match a file we wrote. */
scan.get('/models/:id.usdz', async (req, res, next) => {
  try {
    const id = req.params.id.replace(/\.usdz$/, '');
    const file = await modelExists(id);
    if (!file) return res.status(404).json({ ok: false, message: 'Model not found' });
    res.setHeader('Content-Type', 'model/vnd.usdz+zip');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    createReadStream(file).pipe(res);
  } catch (e) {
    next(e);
  }
});
