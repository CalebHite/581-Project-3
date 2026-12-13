/*
 * Name:         viewerProtocol.ts
 * Description:  Messages shared with the Three.js scan viewer at /viewer/.
 *               This file must stay in sync with backend/viewer/src/main.ts.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  The viewer page is served by the same backend as API_URL.
 * Postconditions: Commands and events use the same type names and field units
 *                 (size in metres, rotation in radians) on web and native.
 * Errors:       parseViewerEvent returns null for anything that is not a
 *               typed viewer message.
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

/** App → viewer. The viewer applies these to the loaded USDZ. */
export type ViewerCommand =
  | { type: 'addTattoo'; id: string; dataUrl: string }
  | { type: 'armTattoo'; id: string | null }
  | { type: 'selectDecal'; decalId: string | null }
  | { type: 'updateDecal'; decalId: string; size?: number; rotation?: number; opacity?: number }
  | { type: 'removeDecal'; decalId: string }
  | { type: 'clearDecals' };

/** Viewer → app. The screen updates its controls from these. */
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

/**
 * Viewer page for one model. The viewer refuses cross-origin model URLs, so
 * only the path is passed and the page loads it from its own origin.
 */
export function viewerUrl(apiUrl: string, modelUrl: string): string {
  const path = modelUrl.startsWith('http') ? new URL(modelUrl).pathname : modelUrl;
  return `${apiUrl}/viewer/?model=${encodeURIComponent(path)}`;
}

/** Accept a postMessage or WebView string only when it has a string type field. */
export function parseViewerEvent(raw: unknown): ViewerEvent | null {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return data && typeof data === 'object' && typeof (data as { type?: unknown }).type === 'string'
      ? (data as ViewerEvent)
      : null;
  } catch {
    // Block: a malformed message is ignored so one bad payload cannot crash the screen.
    return null;
  }
}
