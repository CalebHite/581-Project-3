/*
 * Name:         tattooLibrary.web.ts
 * Description:  Saved tattoos in the browser. IndexedDB holds the PNG data URLs
 *               because localStorage is too small for pictures.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  The page is a secure context where indexedDB exists.
 * Postconditions: Same function names as tattooLibrary.ts. Newest tattoos sort first.
 * Errors:       A failed open or request rejects. The library screen shows that text.
 */
import type { NewTattoo, TattooEntry } from './tattooLibraryTypes';

export type { NewTattoo, TattooEntry } from './tattooLibraryTypes';

const DB = 'styleview';
const STORE = 'tattoos';

/** Open the database and create the object store on the first visit. */
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open tattoo storage'));
  });
}

/** Run one request, then close the database so later calls can open it again. */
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

/** Every saved tattoo, newest first. */
export async function listTattoos(): Promise<TattooEntry[]> {
  const all = await run<TattooEntry[]>('readonly', (s) => s.getAll() as IDBRequest<TattooEntry[]>);
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

/** Store the data URL itself. The web viewer can use uri without another read. */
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

/** Remove one record by id. */
export async function deleteTattoo(id: string) {
  await run('readwrite', (s) => s.delete(id));
}

/** Empty the object store. */
export async function clearTattoos() {
  await run('readwrite', (s) => s.clear());
}

/** The web record already stores a data URL. */
export async function tattooDataUrl(t: TattooEntry): Promise<string> {
  return t.uri;
}
