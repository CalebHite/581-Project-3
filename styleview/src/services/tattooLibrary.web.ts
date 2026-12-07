/** Saved tattoos (web): IndexedDB, since localStorage is too small for PNGs. */
import type { NewTattoo, TattooEntry } from './tattooLibraryTypes';

export type { NewTattoo, TattooEntry } from './tattooLibraryTypes';

const DB = 'styleview';
const STORE = 'tattoos';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open tattoo storage'));
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Tattoo storage failed'));
    });
  } finally {
    db.close();
  }
}

export async function listTattoos(): Promise<TattooEntry[]> {
  const all = await run<TattooEntry[]>('readonly', (s) => s.getAll() as IDBRequest<TattooEntry[]>);
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveTattoo(t: NewTattoo): Promise<TattooEntry> {
  const count = (await listTattoos()).length;
  const entry: TattooEntry = {
    id: `tattoo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: t.name ?? `Tattoo ${count + 1}`,
    createdAt: Date.now(),
    width: t.width,
    height: t.height,
    method: t.method,
    uri: `data:image/png;base64,${t.pngBase64}`,
  };
  await run('readwrite', (s) => s.put(entry));
  return entry;
}

export async function deleteTattoo(id: string) {
  await run('readwrite', (s) => s.delete(id));
}

export async function clearTattoos() {
  await run('readwrite', (s) => s.clear());
}

export async function tattooDataUrl(t: TattooEntry): Promise<string> {
  return t.uri;
}
