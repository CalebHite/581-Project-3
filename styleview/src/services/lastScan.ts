/** Remembers the most recent scan so it can be reopened (e.g. to try more tattoos) without rescanning. */
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

const KEY = 'styleview.lastScanUrl';
const FILE = `${FileSystem.documentDirectory ?? ''}last-scan.txt`;

export async function getLastScanUrl(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) ?? null;
    return (await FileSystem.readAsStringAsync(FILE)).trim() || null;
  } catch {
    return null;
  }
}

export async function setLastScanUrl(url: string) {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, url);
    else await FileSystem.writeAsStringAsync(FILE, url);
  } catch {
    // Convenience only — ignore storage failures.
  }
}
