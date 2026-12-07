/**
 * Messages exchanged with the shared Three.js scan viewer served by the backend at /viewer/.
 * Mirrors backend/viewer/src/main.ts — keep the two in sync.
 */
import type { Ref } from 'react';

export type DecalInfo = {
  decalId: string;
  tattooId: string;
  /** Longest side in metres. */
  size: number;
  /** Radians around the surface normal. */
  rotation: number;
  opacity: number;
};

export type ViewerCommand =
  | { type: 'addTattoo'; id: string; dataUrl: string }
  | { type: 'armTattoo'; id: string | null }
  | { type: 'selectDecal'; decalId: string | null }
  | { type: 'updateDecal'; decalId: string; size?: number; rotation?: number; opacity?: number }
  | { type: 'removeDecal'; decalId: string }
  | { type: 'clearDecals' };

export type ViewerEvent =
  | { type: 'ready' }
  | { type: 'modelLoaded' }
  | { type: 'modelError'; message: string }
  | { type: 'decalPlaced'; decal: DecalInfo }
  | { type: 'decalSelected'; decal: DecalInfo | null }
  | { type: 'decalRemoved'; decalId: string }
  | { type: 'error'; message: string };

export type ScanViewerHandle = { send: (cmd: ViewerCommand) => void };

export type ScanViewerProps = {
  /** Absolute model URL from the scan API (must be served by API_URL). */
  modelUrl: string;
  onEvent: (ev: ViewerEvent) => void;
  ref?: Ref<ScanViewerHandle>;
};

/** Viewer page URL for a model; the viewer only accepts same-origin model paths. */
export function viewerUrl(apiUrl: string, modelUrl: string): string {
  const path = modelUrl.startsWith('http') ? new URL(modelUrl).pathname : modelUrl;
  return `${apiUrl}/viewer/?model=${encodeURIComponent(path)}`;
}

export function parseViewerEvent(raw: unknown): ViewerEvent | null {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return data && typeof data === 'object' && typeof (data as { type?: unknown }).type === 'string'
      ? (data as ViewerEvent)
      : null;
  } catch {
    return null;
  }
}
