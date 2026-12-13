/*
 * Name:         lastScan.ts
 * Description:  Remembers the most recent scan URL so Home can reopen it
 *               (for example to try more tattoos) without a new capture.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  On native, the app document directory is available.
 * Postconditions: The URL is stored in localStorage on web, or last-scan.txt
 *                 in the document directory on a phone.
 * Errors:       Any storage failure returns null or is ignored. Reopening a
 *               scan is a convenience, not required for a new capture.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

const KEY = 'styleview.lastScanUrl';
const FILE = `${FileSystem.documentDirectory ?? ''}last-scan.txt`;

/** Read the saved model URL, or null when nothing has been saved yet. */
export async function getLastScanUrl(): Promise<string | null> {
  try {
    // Block: web has localStorage; native reads a small text file.
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) ?? null;
    return (await FileSystem.readAsStringAsync(FILE)).trim() || null;
  } catch {
    return null;
  }
}

/** Save the model URL from the scan that just finished. */
export async function setLastScanUrl(url: string) {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, url);
    else await FileSystem.writeAsStringAsync(FILE, url);
  } catch {
    // Block: a failed write must not block opening the model that was just built.
  }
}
