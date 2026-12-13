/*
 * Name:         tattooCutoutMl.ts
 * Description:  Cross-platform tattoo background removal, used when the backend
 *               is not on macOS. Mirrors tattoo-cutout/main.swift, with Apple
 *               Vision replaced by the local @imgly/background-removal-node model:
 *               1. Input already transparent → keep it ("alpha").
 *               2. ML foreground mask ("ml"), rejected if it keeps almost nothing
 *                  or almost everything.
 *               3. Colour key against the average border colour ("key").
 *               Output is a cropped RGBA PNG, max 1024 px on the longest side.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue and block summaries on each step.
 * Preconditions:  sharp and the ONNX package are installed. No network call.
 * Postconditions: method is "ml", "key", or "alpha". The PNG is cropped to ink.
 * Errors:       Undecodable or tiny images throw AppError 400 BAD_IMAGE.
 *               An empty mask after crop throws the same code.
 */
import { removeBackground } from '@imgly/background-removal-node';
import sharp from 'sharp';
import { AppError } from '../middleware/errors.js';

const MAX_SIDE = 1024;

type Raw = { data: Buffer; width: number; height: number }; // RGBA8, straight (non-premultiplied) alpha

export type MlCutoutResult = { png: Buffer; method: 'ml' | 'key' | 'alpha'; width: number; height: number };

/** Decode, honor EXIF rotation, cap the long side at 1024, and return straight RGBA. */
async function toRaw(input: Buffer): Promise<Raw> {
  const { data, info } = await sharp(input)
    .rotate() // honour EXIF orientation
    .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const pixels = (r: Raw) => r.width * r.height;

/** Share of pixels whose alpha is below the cutoff. 1 means fully transparent. */
function transparentFraction(r: Raw, below = 250): number {
  let n = 0;
  for (let i = 3; i < r.data.length; i += 4) if (r.data[i] < below) n++;
  return n / pixels(r);
}

/** Fade out pixels close to the average colour of the image border. */
function keyCutout(r: Raw): Raw {
  const { data, width: w, height: h } = r;
  let sr = 0, sg = 0, sb = 0, n = 0;
  const sample = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    sr += data[i]; sg += data[i + 1]; sb += data[i + 2]; n++;
  };
  for (let x = 0; x < w; x++) { sample(x, 0); sample(x, h - 1); }
  for (let y = 0; y < h; y++) { sample(0, y); sample(w - 1, y); }
  const bg = [sr / n / 255, sg / n / 255, sb / n / 255];
  const t0 = 0.1, t1 = 0.3;
  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += 4) {
    const dr = out[i] / 255 - bg[0], dg = out[i + 1] / 255 - bg[1], db = out[i + 2] / 255 - bg[2];
    const d = Math.sqrt((dr * dr + dg * dg + db * db) / 3);
    const k = Math.min(1, Math.max(0, (d - t0) / (t1 - t0)));
    out[i + 3] = Math.round(out[i + 3] * k);
  }
  return { data: out, width: w, height: h };
}

/** ML mask. null means "fall back to colour key" (model failed or mask is useless). */
async function mlCutout(src: Raw): Promise<Raw | null> {
  const png = await sharp(src.data, { raw: { width: src.width, height: src.height, channels: 4 } }).png().toBuffer();
  let blob: Blob;
  try {
    blob = await removeBackground(new Blob([new Uint8Array(png)], { type: 'image/png' }), {
      model: 'medium',
      output: { format: 'image/png', quality: 1 },
    });
  } catch (e) {
    console.warn('ML background removal failed, using colour key:', (e as Error)?.message);
    return null;
  }
  const out = await toRaw(Buffer.from(await blob.arrayBuffer()));
  if (out.width !== src.width || out.height !== src.height) return null;
  // Block: a mask that is empty or covers the whole sheet is not a tattoo.
  const kept = 1 - transparentFraction(out, 128);
  return kept < 0.002 || kept > 0.92 ? null : out;
}

/** Crop to visible alpha plus 4 px of padding, then encode PNG. */
async function cropToPng(r: Raw): Promise<{ png: Buffer; width: number; height: number }> {
  let minX = r.width, minY = r.height, maxX = -1, maxY = -1;
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      if (r.data[(y * r.width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) throw new AppError(400, 'BAD_IMAGE', "That picture can't be used: no tattoo found after removing the background.");
  const pad = 4;
  const left = Math.max(0, minX - pad), top = Math.max(0, minY - pad);
  const width = Math.min(r.width, maxX + pad + 1) - left;
  const height = Math.min(r.height, maxY + pad + 1) - top;
  const png = await sharp(r.data, { raw: { width: r.width, height: r.height, channels: 4 } })
    .extract({ left, top, width, height })
    .png()
    .toBuffer();
  return { png, width, height };
}

export async function cutoutTattooMl(image: Buffer): Promise<MlCutoutResult> {
  let src: Raw;
  try {
    src = await toRaw(image);
  } catch {
    throw new AppError(400, 'BAD_IMAGE', "That picture can't be used: it could not be decoded. Please use a JPEG or PNG.");
  }
  if (Math.max(src.width, src.height) < 16) {
    throw new AppError(400, 'BAD_IMAGE', "That picture can't be used: it is too small.");
  }

  let method: MlCutoutResult['method'];
  let result: Raw;
  // Block: already-transparent art skips both the model and the colour key.
  if (transparentFraction(src) > 0.01) {
    method = 'alpha';
    result = src;
  } else {
    const ml = await mlCutout(src);
    method = ml ? 'ml' : 'key';
    result = ml ?? keyCutout(src);
  }
  return { method, ...(await cropToPng(result)) };
}
