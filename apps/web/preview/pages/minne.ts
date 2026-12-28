import { get } from "./kept";

/** Answers for the pictures and receipts that whoever tries the portal has added. Everything else goes straight to the server. */
interface Worker {
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
  addEventListener(type: "install" | "activate", work: (e: { waitUntil(p: Promise<unknown>): void }) => void): void;
  addEventListener(type: "fetch", work: (e: { request: Request; respondWith(r: Promise<Response>): void }) => void): void;
}
const me = globalThis as unknown as Worker;
me.addEventListener("install", (e) => e.waitUntil(me.skipWaiting()));
me.addEventListener("activate", (e) => e.waitUntil(me.clients.claim()));

/** Safari asks for a film a piece at a time, and plays nothing that does not come so. */
function piece(bytes: ArrayBuffer, type: string, range: string | null): Response {
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes" };
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  if (!asked) return new Response(bytes, { headers });
  const from = asked[1] ? Number(asked[1]) : bytes.byteLength - Number(asked[2]);
  const to = Math.min(asked[1] && asked[2] ? Number(asked[2]) : Infinity, bytes.byteLength - 1);
  return new Response(bytes.slice(from, to + 1), { status: 206, headers: { ...headers, "Content-Range": `bytes ${from}-${to}/${bytes.byteLength}` } });
}
me.addEventListener("fetch", (e) => {
  const id = /\/_blob\/([\w-]+)$/.exec(new URL(e.request.url).pathname)?.[1];
  if (!id) return;
  e.respondWith(get<{ bytes: ArrayBuffer; type: string }>("blobs", id).then((kept) => (kept ? piece(kept.bytes, kept.type, e.request.headers.get("range")) : new Response("", { status: 404 }))));
});
