type Store = "kept" | "rows" | "blobs";

/** What the version on GitHub Pages remembers. It lies in the browser of whoever is trying it, and nowhere else. */
let opened: Promise<IDBDatabase> | undefined;
const database = () =>
  (opened ??= new Promise((done, fail) => {
    const asked = indexedDB.open("ljuset-prov", 1);
    asked.onupgradeneeded = () => ["kept", "rows", "blobs"].forEach((name) => asked.result.createObjectStore(name));
    asked.onsuccess = () => done(asked.result);
    asked.onerror = () => fail(asked.error);
  }));
async function work<T>(store: Store, mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((done, fail) => {
    const t = db.transaction(store, mode);
    const asked = what(t.objectStore(store));
    t.oncomplete = () => done(asked.result);
    t.onerror = t.onabort = () => fail(t.error);
  });
}
export const get = <T>(store: Store, name: string) => work<T | undefined>(store, "readonly", (s) => s.get(name));
export const put = (store: Store, name: string, value: unknown) => work(store, "readwrite", (s) => s.put(value, name));
export const clear = (store: Store) => work(store, "readwrite", (s) => s.clear());
