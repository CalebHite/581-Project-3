/*
 * Name:         tattooLibrary.ts
 * Description:  Saved tattoos on iOS and Android. Transparent PNGs live in the
 *               app document directory. index.json is the list, newest first.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  FileSystem.documentDirectory is set by Expo.
 * Postconditions: Each save writes a PNG and updates the index. delete and
 *                 clear remove the files they own.
 * Errors:       A missing index is treated as an empty library. Write failures
 *               propagate to the screen that called save or delete.
 */
import * as FileSystem from 'expo-file-system/legacy';
import type { NewTattoo, TattooEntry } from './tattooLibraryTypes';

export type { NewTattoo, TattooEntry } from './tattooLibraryTypes';

const DIR = `${FileSystem.documentDirectory}tattoos/`;
const INDEX = `${DIR}index.json`;
type Meta = Omit<TattooEntry, 'uri'>;

/** Read the index. A missing file means the library is empty. */
async function readIndex(): Promise<Meta[]> {
  try {
    return JSON.parse(await FileSystem.readAsStringAsync(INDEX)) as Meta[];
  } catch {
    return [];
  }
}

/** Create the folder if needed, then replace the whole index. */
async function writeIndex(items: Meta[]) {
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => undefined);
  await FileSystem.writeAsStringAsync(INDEX, JSON.stringify(items));
}

const fileFor = (id: string) => `${DIR}${id}.png`;

/** Index entries plus the file URI the image component can load. */
export async function listTattoos(): Promise<TattooEntry[]> {
  return (await readIndex()).map((m) => ({ ...m, uri: fileFor(m.id) }));
}

/** Write the PNG, then put the new record at the front of the index. */
export async function saveTattoo(t: NewTattoo): Promise<TattooEntry> {
  const items = await readIndex();
  const meta: Meta = {
    id: `tattoo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: t.name ?? `Tattoo ${items.length + 1}`,
    createdAt: Date.now(),
    width: t.width,
    height: t.height,
    method: t.method,
  };
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => undefined);
  await FileSystem.writeAsStringAsync(fileFor(meta.id), t.pngBase64, { encoding: FileSystem.EncodingType.Base64 });
  await writeIndex([meta, ...items]);
  return { ...meta, uri: fileFor(meta.id) };
}

/** Remove one PNG and drop it from the index. Missing files are fine. */
export async function deleteTattoo(id: string) {
  await FileSystem.deleteAsync(fileFor(id), { idempotent: true });
  await writeIndex((await readIndex()).filter((m) => m.id !== id));
}

/** Delete the whole tattoos folder, index included. */
export async function clearTattoos() {
  await FileSystem.deleteAsync(DIR, { idempotent: true });
}

/** PNG as a data URL so the WebView viewer can load it without a file path. */
export async function tattooDataUrl(t: TattooEntry): Promise<string> {
  const b64 = await FileSystem.readAsStringAsync(fileFor(t.id), { encoding: FileSystem.EncodingType.Base64 });
  return `data:image/png;base64,${b64}`;
}
