import { get, indexFrom, keyFrom, unlock, type Index } from "./vault";

/** Stands between the pages and the server, and unlocks each file as it is asked for. */
interface Worker {
  location: Location;
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
  addEventListener(type: "install" | "activate", work: (e: { waitUntil(p: Promise<unknown>): void }) => void): void;
  addEventListener(type: "fetch", work: (e: { request: Request; respondWith(r: Promise<Response>): void }) => void): void;
}
const me = globalThis as unknown as Worker;
const BASE = new URL("./", me.location.href).pathname;
/** What anyone can read: the page that asks for the key, its letters and this file. */
const OPEN = /^(|index\.html|404\.html|sw\.js|README\.md|fonts\/.*|prov\/.*)$/;

me.addEventListener("install", (e) => e.waitUntil(me.skipWaiting()));
me.addEventListener("activate", (e) => e.waitUntil(me.clients.claim()));

let from: string | undefined;
let key: CryptoKey | undefined;
let index: Index | undefined;
async function ready(fresh: boolean): Promise<CryptoKey | undefined> {
  const link = await get<string>("kept", "key");
  if (link !== from) key = index = undefined;
  from = link;
  if (!link) return undefined;
  key ??= await keyFrom(link);
  if (fresh || !index) index = await indexFrom(BASE, key).catch((e: unknown) => index ?? Promise.reject(e));
  return key;
}

/** Safari asks for a film a piece at a time, and plays nothing that does not come so. */
function piece(bytes: ArrayBuffer, type: string, range: string | null): Response {
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  if (!asked) return new Response(bytes, { headers: { "Content-Type": type, "Accept-Ranges": "bytes" } });
  const from = asked[1] ? Number(asked[1]) : bytes.byteLength - Number(asked[2]);
  const to = Math.min(asked[1] && asked[2] ? Number(asked[2]) : Infinity, bytes.byteLength - 1);
  return new Response(bytes.slice(from, to + 1), { status: 206, headers: { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Range": `bytes ${from}-${to}/${bytes.byteLength}` } });
}
const gone = () => new Response("", { status: 404 });

async function own(id: string, range: string | null): Promise<Response> {
  const kept = await get<{ bytes: ArrayBuffer; type: string }>("blobs", id);
  return kept ? piece(kept.bytes, kept.type, range) : gone();
}
async function answer(path: string, request: Request): Promise<Response> {
  const page = request.mode === "navigate";
  // Without a key the server answers, and what it has to say is the page that asks for one.
  if (!(await ready(page))) return fetch(request);
  const file = index!.files[path.endsWith("/") ? `${path}index.html` : path];
  if (!file) return page && index!.files[`${path}/index.html`] ? Response.redirect(`${BASE}${path}/`) : gone();
  // A file never changes: another content lies at another address.
  const got = await fetch(`${BASE}prov/${file.at}.bin`, { cache: "force-cache" });
  if (!got.ok) return gone();
  return piece(await unlock(key!, await got.arrayBuffer(), file.packed), file.type, request.headers.get("range"));
}

me.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== me.location.origin || e.request.method !== "GET") return;
  const id = /\/_blob\/([\w-]+)$/.exec(url.pathname)?.[1];
  if (id) return e.respondWith(own(id, e.request.headers.get("range")));
  if (!url.pathname.startsWith(BASE)) return;
  const path = decodeURIComponent(url.pathname.slice(BASE.length));
  if (OPEN.test(path)) return;
  e.respondWith(answer(path, e.request));
});
