// Caché local en IndexedDB (cabe mucho más que localStorage). Si el navegador no la deja usar
// (ventana privada, por ejemplo), la app sigue funcionando en memoria y solo pierde el modo sin conexión.

import { STUDIO, dbNameFor } from './config';

type StoreName = 'docs' | 'queue' | 'meta';

let dbp: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (!dbp) {
    dbp = new Promise((resolve) => {
      try {
        const req = indexedDB.open(dbNameFor(STUDIO), 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          d.createObjectStore('docs', { keyPath: 'id' });
          d.createObjectStore('queue', { keyPath: 'id' });
          d.createObjectStore('meta');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbp;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function all<T>(store: StoreName): Promise<T[]> {
  const db = await open();
  if (!db) return [];
  try {
    return await wrap(db.transaction(store).objectStore(store).getAll() as IDBRequest<T[]>);
  } catch {
    return [];
  }
}

export async function putMany(store: StoreName, values: unknown[]): Promise<void> {
  const db = await open();
  if (!db || values.length === 0) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      for (const v of values) os.put(v);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* sin caché local */
  }
}

export async function removeKeys(store: StoreName, keys: string[]): Promise<void> {
  const db = await open();
  if (!db || keys.length === 0) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      for (const k of keys) os.delete(k);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* nada */
  }
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  try {
    return (await wrap(db.transaction('meta').objectStore('meta').get(key))) as T | undefined;
  } catch {
    return undefined;
  }
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await open();
  if (!db) return;
  try {
    await wrap(db.transaction('meta', 'readwrite').objectStore('meta').put(value, key));
  } catch {
    /* nada */
  }
}

export async function clearAll(): Promise<void> {
  const db = await open();
  if (!db) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['docs', 'queue', 'meta'], 'readwrite');
      tx.objectStore('docs').clear();
      tx.objectStore('queue').clear();
      tx.objectStore('meta').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* nada */
  }
}
