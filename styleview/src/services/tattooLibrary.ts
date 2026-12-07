/** Saved tattoos (native): transparent PNGs in the app's document directory + index.json. */
import * as FileSystem from 'expo-file-system/legacy';
import type { NewTattoo, TattooEntry } from './tattooLibraryTypes';

export type { NewTattoo, TattooEntry } from './tattooLibraryTypes';

const DIR = `${FileSystem.documentDirectory}tattoos/`;
const INDEX = `${DIR}index.json`;
type Meta = Omit<TattooEntry, 'uri'>;

async function readIndex(): Promise<Meta[]> {
  try {
    return JSON.parse(await FileSystem.readAsStringAsync(INDEX)) as Meta[];
  } catch {
    return [];
  }
}

async function writeIndex(items: Meta[]) {
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => undefined);
  await FileSystem.writeAsStringAsync(INDEX, JSON.stringify(items));
}

const fileFor = (id: string) => `${DIR}${id}.png`;

export async function listTattoos(): Promise<TattooEntry[]> {
  return (await readIndex()).map((m) => ({ ...m, uri: fileFor(m.id) }));
}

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

export async function deleteTattoo(id: string) {
  await FileSystem.deleteAsync(fileFor(id), { idempotent: true });
  await writeIndex((await readIndex()).filter((m) => m.id !== id));
}

export async function clearTattoos() {
  await FileSystem.deleteAsync(DIR, { idempotent: true });
}

export async function tattooDataUrl(t: TattooEntry): Promise<string> {
  const b64 = await FileSystem.readAsStringAsync(fileFor(t.id), { encoding: FileSystem.EncodingType.Base64 });
  return `data:image/png;base64,${b64}`;
}
