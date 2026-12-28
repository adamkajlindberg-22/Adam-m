/**
 * The version to go through on GitHub Pages. That place is open to everyone, so everything there is locked files, and
 * the key is only in the link. This is what the lock and the memory in the browser have in common.
 */
export interface Index {
  /** From the address of a file to where it lies, what it is and whether it was packed before it was locked. */
  files: Record<string, { at: string; type: string; packed?: 1 }>;
}
type Store = "kept" | "rows" | "blobs";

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

/** The key as it stands in the link, made ready to unlock files with. */
export async function keyFrom(link: string): Promise<CryptoKey> {
  const raw = Uint8Array.from(atob(link.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
  const base = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: new TextEncoder().encode("files") }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
}
export async function unlock(key: CryptoKey, bytes: ArrayBuffer, packed?: 1): Promise<ArrayBuffer> {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return packed ? new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : plain;
}
/** Says no with an error when the key does not fit. */
export async function indexFrom(base: string, key: CryptoKey, cache: RequestCache = "no-cache"): Promise<Index> {
  const got = await fetch(`${base}prov/index.bin`, { cache });
  if (!got.ok) throw new Error("away");
  return JSON.parse(new TextDecoder().decode(await unlock(key, await got.arrayBuffer(), 1))) as Index;
}
