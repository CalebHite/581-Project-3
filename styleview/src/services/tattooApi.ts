/*
 * Name:         tattooApi.ts
 * Description:  Sends a tattoo picture to the backend and returns the
 *               transparent PNG. Also turns the cutout method into a short label.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  API_URL reaches POST /api/tattoo/cutout/base64.
 * Postconditions: The returned png is base64 with no data-URL prefix.
 * Errors:       Unreachable backend, HTTP errors, and non-images throw Error
 *               with a message the library screen can show.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { API_URL } from '../config';

export type CutoutMethod = 'vision' | 'ml' | 'key' | 'alpha';
export type CutoutResult = { png: string; method: CutoutMethod; width: number; height: number };

/** Read a local URI as raw base64, stripping a data-URL prefix on web. */
async function uriToBase64(uri: string): Promise<string> {
  if (Platform.OS !== 'web') {
    return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  }
  const blob = await (await fetch(uri)).blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that picture'));
    reader.readAsDataURL(blob);
  });
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

/**
 * Upload a picture. The backend removes the background and returns a
 * transparent PNG as base64. Prefer the base64 ImagePicker already provided.
 */
export async function cutoutTattoo(image: { uri: string; base64?: string | null }): Promise<CutoutResult> {
  const b64 = image.base64 || (await uriToBase64(image.uri));
  let r: Response;
  try {
    r = await fetch(`${API_URL}/api/tattoo/cutout/base64`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: b64 }),
    });
  } catch {
    throw new Error(`Could not reach the StyleView backend at ${API_URL}. Is it running on your Mac?`);
  }
  const data = await r.json().catch(() => null);
  if (!r.ok || !data?.ok) throw new Error(data?.message ?? `Background removal failed (HTTP ${r.status}).`);
  return data as CutoutResult;
}

/** One-line explanation of which cutout path produced this PNG. */
export function describeMethod(m: CutoutMethod): string {
  if (m === 'vision') return 'Background removed with Apple Vision';
  if (m === 'ml') return 'Background removed with the on-device ML model';
  if (m === 'alpha') return 'Kept the picture’s existing transparency';
  return 'Background removed by colour (plain background)';
}
