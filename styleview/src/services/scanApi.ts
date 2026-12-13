/*
 * Name:         scanApi.ts
 * Description:  Client for the person-scan API: status, photo upload, and the
 *               absolute URL of a finished USDZ model.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  API_URL points at a running StyleView backend.
 * Postconditions: reconstructPersonScan returns modelId and a relative modelUrl
 *                 on success. modelAbsoluteUrl is safe to open or download.
 * Errors:       Network and HTTP failures throw Error with the server message
 *               when the body includes one.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { API_URL } from '../config';

export type ScanStatus = {
  ok: boolean;
  macOS: boolean;
  cli: string;
  minPhotos: number;
  recommendedPhotos: number;
};

export type ScanResult = {
  ok: boolean;
  modelId: string;
  modelUrl: string;
};

/** Ask whether this machine can run Apple Photogrammetry and how many photos it wants. */
export async function fetchScanStatus(): Promise<ScanStatus> {
  const r = await fetch(`${API_URL}/api/scan/status`);
  if (!r.ok) throw new Error(`Could not reach scan service at ${API_URL}`);
  return r.json();
}

/**
 * Send the captured photos and wait for a USDZ.
 * Web can build a real multipart body. React Native file parts in FormData are
 * unreliable, so the phone sends base64 JPEGs instead.
 */
export async function reconstructPersonScan(photoUris: string[]): Promise<ScanResult> {
  // Block: browser upload as multipart files named "photos".
  if (Platform.OS === 'web') {
    const form = new FormData();
    const blobs = await Promise.all(
      photoUris.map(async (uri, i) => {
        const r = await fetch(uri);
        const b = await r.blob();
        return new File([b], `capture_${i}.jpg`, { type: b.type || 'image/jpeg' });
      }),
    );
    for (const f of blobs) form.append('photos', f);
    const r = await fetch(`${API_URL}/api/scan/reconstruct`, { method: 'POST', body: form });
    const data = await r.json();
    if (!r.ok) throw new Error(data?.message ?? 'Reconstruction failed');
    return data;
  }

  // Block: native upload. Read each photo as base64 and POST one JSON body.
  const images = await Promise.all(
    photoUris.map((uri) =>
      FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 }),
    ),
  );
  const r = await fetch(`${API_URL}/api/scan/reconstruct/base64`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ images }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.message ?? 'Reconstruction failed');
  return data;
}

/** Turn a relative /api/scan/models URL into an absolute URL on API_URL. */
export function modelAbsoluteUrl(modelUrl: string): string {
  if (modelUrl.startsWith('http')) return modelUrl;
  return `${API_URL}${modelUrl}`;
}
