/*
 * Name:         photogrammetryMac.ts
 * Description:  Turns a set of photos into a USDZ by running the scan-reconstruct
 *               CLI (Apple PhotogrammetrySession). Models are kept under the
 *               user's home directory so they survive a backend restart.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  macOS 13+ on Apple silicon, and
 *                 backend/native/.build/release/scan-reconstruct
 *                 (or PHOTOGRAMMETRY_CLI pointing at that binary).
 * Postconditions: Returns a new id and the path of the saved .usdz.
 *                 The temp image folder is deleted after a successful copy.
 * Errors:       Non-macOS and fewer than 10 photos throw before the CLI runs.
 *               CLI failure (including PhotogrammetrySession processError) throws
 *               Error whose message is the CLI stderr, which errorHandler logs.
 */
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const nativeRoot = fileURLToPath(new URL('../../native', import.meta.url));

/** Default binary from `swift build -c release` inside backend/native. */
function defaultCliPath() {
  return path.join(nativeRoot, '.build', 'release', 'scan-reconstruct');
}

/** PHOTOGRAMMETRY_CLI overrides the default release binary. */
export function photogrammetryCliPath(): string {
  return process.env.PHOTOGRAMMETRY_CLI?.trim() || defaultCliPath();
}

/** Object Capture only exists on macOS. */
export function isMacOS(): boolean {
  return process.platform === 'darwin';
}

/**
 * Write JPEGs to a temp folder, run the CLI, and copy person.usdz into
 * ~/.styleview/models/<id>.usdz.
 */
export async function buildPhotogrammetryModelFromBuffers(buffers: Buffer[]): Promise<{ id: string; usdzPath: string }> {
  if (!isMacOS()) {
    throw new Error('Object Capture reconstruction requires the StyleView backend on macOS.');
  }
  if (buffers.length < 10) {
    throw new Error('Need at least 10 photos around the person (20+ recommended).');
  }

  const id = randomUUID();
  const work = path.join(tmpdir(), `styleview-scan-${id}`);
  const inputDir = path.join(work, 'images');
  const outFile = path.join(work, 'person.usdz');
  await mkdir(inputDir, { recursive: true });

  // Block: numbered names so the CLI sees a stable set of JPEG files.
  for (let i = 0; i < buffers.length; i++) {
    const name = `capture_${String(i).padStart(4, '0')}.jpg`;
    await writeFile(path.join(inputDir, name), buffers[i]);
  }

  const cli = photogrammetryCliPath();
  try {
    // Block: a full walk can take many minutes. 20 minutes is the hard stop.
    await execFileAsync(cli, [inputDir, outFile], {
      timeout: 20 * 60 * 1000,
      maxBuffer: 4 * 1024 * 1024,
    });
  } catch (e: any) {
    const hint = 'Build the CLI: cd backend/native && swift build -c release (macOS 13+, Xcode).';
    // Block: stderr is the PhotogrammetrySession message (often "processError").
    throw new Error(e?.stderr?.toString?.() || e?.message || `Photogrammetry failed. ${hint}`);
  }

  const modelsDir = path.join(homedir(), '.styleview', 'models');
  await mkdir(modelsDir, { recursive: true });
  const dest = path.join(modelsDir, `${id}.usdz`);
  await writeFile(dest, await readFile(outFile));

  await rm(work, { recursive: true, force: true });
  return { id, usdzPath: dest };
}

/** Same build, starting from multer memory files. */
export async function buildPhotogrammetryModel(files: Express.Multer.File[]) {
  return buildPhotogrammetryModelFromBuffers(files.map((f) => f.buffer));
}

/**
 * Path of a saved model, or null. The id is checked against a directory listing
 * so a crafted id cannot escape ~/.styleview/models.
 */
export async function modelExists(id: string): Promise<string | null> {
  const p = path.join(homedir(), '.styleview', 'models', `${id}.usdz`);
  const names = await readdir(path.dirname(p)).catch((): string[] => []);
  if (!names.includes(`${id}.usdz`)) return null;
  return p;
}
