/*
 * Name:         tattooCutout.ts
 * Description:  Tattoo background removal.
 *               macOS:  tattoo-cutout CLI (Apple Vision, colour-key fallback).
 *               Others: local ONNX model (see tattooCutoutMl.ts).
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  On macOS, `swift build -c release` has produced tattoo-cutout,
 *                 unless TATTOO_CLI points somewhere else.
 * Postconditions: Returns a cropped RGBA PNG and the method name
 *                 (vision, ml, key, or alpha) plus pixel width and height.
 * Errors:       Unreadable images and a missing CLI become AppError.
 *               The temp folder is removed either way.
 */
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { AppError } from '../middleware/errors.js';
import { isMacOS } from './photogrammetryMac.js';
import { cutoutTattooMl } from './tattooCutoutMl.js';

const execFileAsync = promisify(execFile);
const nativeRoot = fileURLToPath(new URL('../../native', import.meta.url));

export type CutoutMethod = 'vision' | 'ml' | 'key' | 'alpha';
export type CutoutResult = { png: Buffer; method: CutoutMethod; width: number; height: number };

/** TATTOO_CLI overrides the default release binary. */
export function tattooCliPath(): string {
  return process.env.TATTOO_CLI?.trim() || path.join(nativeRoot, '.build', 'release', 'tattoo-cutout');
}

/** Magic-byte check so obviously wrong uploads fail fast with a friendly error. */
export function looksLikeImage(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  const jpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const png = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
  const heic = buf.toString('ascii', 4, 8) === 'ftyp';
  const gif = buf.toString('ascii', 0, 3) === 'GIF';
  return jpeg || png || webp || heic || gif;
}

/** Run Vision on macOS. Every other OS uses the ONNX pipeline. */
export async function cutoutTattoo(image: Buffer): Promise<CutoutResult> {
  // Block: Windows and Linux have no Vision framework.
  if (!isMacOS()) return cutoutTattooMl(image);
  const work = path.join(tmpdir(), `styleview-tattoo-${randomUUID()}`);
  const input = path.join(work, 'input');
  const output = path.join(work, 'tattoo.png');
  await mkdir(work, { recursive: true });
  try {
    await writeFile(input, image);
    let stdout: string;
    try {
      ({ stdout } = await execFileAsync(tattooCliPath(), [input, output], { timeout: 60_000 }));
    } catch (e: any) {
      const stderr: string = e?.stderr?.toString?.() ?? '';
      // Block: BAD_IMAGE is the picture's fault. ENOENT means the CLI was never built.
      if (stderr.startsWith('BAD_IMAGE:')) {
        throw new AppError(400, 'BAD_IMAGE', `That picture can't be used: ${stderr.slice(10).trim()}.`);
      }
      if (e?.code === 'ENOENT') {
        throw new AppError(
          500,
          'CLI_MISSING',
          'tattoo-cutout is not built. Run: cd backend/native && swift build -c release',
        );
      }
      throw new AppError(500, 'CUTOUT_FAILED', stderr.trim() || 'Background removal failed.');
    }
    // Block: the CLI prints one JSON line; take the last line in case of extra logs.
    const info = JSON.parse(stdout.trim().split('\n').pop() ?? '{}');
    return { png: await readFile(output), method: info.method, width: info.width, height: info.height };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
