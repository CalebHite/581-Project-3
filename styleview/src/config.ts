/*
 * Name:         config.ts
 * Description:  Chooses the StyleView backend base URL used by every API call.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  EXPO_PUBLIC_API_URL is optional. Expo may supply a debugger host.
 * Postconditions: API_URL is a single origin with no trailing slash, port 3001
 *                 unless the env value already includes a port.
 * Errors:       None thrown. A bad or empty env value is ignored.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** Keep a single URL. Reject empty values and comma-separated lists. */
function saneEnvUrl(): string | undefined {
  const raw = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/$/, '');
  if (!raw || raw.includes(',')) return undefined;
  return raw;
}

/** Host name Expo used to reach this dev machine, without the Metro port. */
function lanHostFromExpo(): string | undefined {
  const raw =
    Constants.expoGoConfig?.debuggerHost ??
    (Constants.expoConfig as { hostUri?: string } | null)?.hostUri;
  if (typeof raw !== 'string' || !raw) return undefined;
  return raw.split(':')[0];
}

/**
 * Web always honors EXPO_PUBLIC_API_URL, including localhost.
 * A phone ignores a localhost env value and uses the Mac's LAN address instead,
 * because "localhost" on the phone is the phone itself.
 */
function resolveApiUrl(): string {
  const env = saneEnvUrl();
  // Block: web, or a native env URL that already points at a real host.
  if (env && (Platform.OS === 'web' || !/localhost|127\.0\.0\.1/.test(env))) {
    return env;
  }
  // Block: phone on the same Wi-Fi as the Expo dev server.
  const lan = lanHostFromExpo();
  if (lan) return `http://${lan}:3001`;
  return env ?? 'http://localhost:3001';
}

export const API_URL = resolveApiUrl();
