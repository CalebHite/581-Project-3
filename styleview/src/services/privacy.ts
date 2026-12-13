/*
 * Name:         privacy.ts
 * Description:  Production web Content-Security-Policy. The page may talk only
 *               to this app and the StyleView backend (API plus the embedded
 *               3D viewer), plus local blob and data URLs.
 * Programmer:   Caleb Hite
 * Created:      2026-11-09
 * Revisions:    2026-12-06  frame-src and script-src include the viewer origin.
 *               2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  Called once at startup. API_URL is already resolved.
 * Postconditions: In a production web build, a CSP meta tag is the first child
 *                 of <head>. Dev, iOS, and Android are unchanged.
 * Errors:       None. Non-web and development builds return immediately.
 */
import { Platform } from 'react-native';
import { API_URL } from '../config';

/** Install the production web CSP. No effect in dev or on a phone. */
export function applyNetworkRestriction() {
  // Block: Expo dev needs extra hosts, and native apps do not use this meta tag.
  if (Platform.OS !== 'web' || __DEV__ || typeof document === 'undefined') return;

  const meta = document.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  // Block: viewer iframe, its script, and tattoo/model fetches all use API_URL.
  meta.content =
    `default-src 'self'; connect-src 'self' ${API_URL} data: blob:; img-src 'self' data: blob:; ` +
    `media-src 'self' blob:; worker-src 'self' blob:; frame-src ${API_URL}; ` +
    `script-src 'self' ${API_URL} 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:`;

  document.head.prepend(meta);
}
