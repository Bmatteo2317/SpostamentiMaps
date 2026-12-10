import type { GeoInfo } from "./types";

const DB_NAME = "timeline-viaggi";
const DB_VERSION = 1;
const STORE_KV = "kv";
const STORE_CACHE = "geocache";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB non disponibile"));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV);
        if (!db.objectStoreNames.contains(STORE_CACHE)) db.createObjectStore(STORE_CACHE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Apertura IndexedDB fallita"));
    });
  }
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Operazione IndexedDB fallita"));
  });
}

async function withStore<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => Promise<T> | T,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const objectStore = tx.objectStore(store);
    let result: T;
    Promise.resolve(fn(objectStore))
      .then((value) => {
        result = value;
      })
      .catch(reject);
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? new Error("Transazione IndexedDB fallita"));
    tx.onabort = () => reject(tx.error ?? new Error("Transazione IndexedDB annullata"));
  });
}

/* ------------------------------- dataset -------------------------------- */

const DATASET_KEY = "dataset";

export async function saveDataset<T>(dataset: T): Promise<void> {
  try {
    await withStore(STORE_KV, "readwrite", (store) => requestToPromise(store.put(dataset, DATASET_KEY)));
  } catch {
    // spazio esaurito o modalità privata: l'app continua a funzionare in memoria
  }
}

export async function loadDataset<T>(): Promise<T | null> {
  try {
    const value = await withStore(STORE_KV, "readonly", (store) =>
      requestToPromise<T | undefined>(store.get(DATASET_KEY)),
    );
    return value ?? null;
  } catch {
    return null;
  }
}

export async function clearAllData(): Promise<void> {
  try {
    await withStore(STORE_KV, "readwrite", (store) => requestToPromise(store.clear()));
    await withStore(STORE_CACHE, "readwrite", (store) => requestToPromise(store.clear()));
  } catch {
    // ignora: i dati in memoria vengono comunque azzerati dal chiamante
  }
}

/* ------------------------------ geocache -------------------------------- */

export async function cacheGet(key: string): Promise<GeoInfo | null> {
  try {
    const value = await withStore(STORE_CACHE, "readonly", (store) =>
      requestToPromise<GeoInfo | undefined>(store.get(key)),
    );
    return value ?? null;
  } catch {
    return null;
  }
}

export async function cacheGetMany(keys: string[]): Promise<Map<string, GeoInfo>> {
  const result = new Map<string, GeoInfo>();
  if (!keys.length) return result;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, "readonly");
      const store = tx.objectStore(STORE_CACHE);
      for (const key of keys) {
        const request = store.get(key);
        request.onsuccess = () => {
          const value = request.result as GeoInfo | undefined;
          if (value) result.set(key, value);
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => resolve();
    });
  } catch {
    return result;
  }
  return result;
}

export async function cachePut(key: string, geo: GeoInfo): Promise<void> {
  try {
    await withStore(STORE_CACHE, "readwrite", (store) => requestToPromise(store.put(geo, key)));
  } catch {
    // la cache è un'ottimizzazione: se fallisce si continua
  }
}

export async function cacheCount(): Promise<number> {
  try {
    return await withStore(STORE_CACHE, "readonly", (store) => requestToPromise<number>(store.count()));
  } catch {
    return 0;
  }
}
