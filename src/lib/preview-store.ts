/**
 * Tab thumbnails, in IndexedDB. The background writes them and pages read them
 * directly, both share the extension's origin.
 *
 * Keyed by URL and not by tab id, so they still apply after a restart.
 */
const DB_NAME = 'previews';
const STORE = 'thumbnails';

let opening: Promise<IDBDatabase> | undefined;

function asPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function open() {
  if (!opening) {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    opening = asPromise(request);
    opening.catch(() => { opening = undefined; });
  }
  return opening;
}

async function getStore(mode: IDBTransactionMode) {
  const db = await open();
  return db.transaction(STORE, mode).objectStore(STORE);
}

export async function getPreview(url: string): Promise<Blob | undefined> {
  return asPromise((await getStore('readonly')).get(url));
}

export async function savePreview(url: string, image: Blob) {
  await asPromise((await getStore('readwrite')).put(image, url));
}

/** Deletes the previews that don't pass the filter. */
export async function keepPreviews(filter: (url: string) => boolean) {
  const store = await getStore('readwrite');
  const keys = await asPromise(store.getAllKeys());
  keys.filter((key) => !filter(key as string)).forEach((key) => store.delete(key));
}
