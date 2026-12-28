import { get, put } from "./kept";

/**
 * Stands in for what the private link has around it: a store for rows, one for pictures, and a way to save a file. All of
 * it lies in this browser and nowhere else. The AI is not here, so the sources' own words are the answer.
 */
type Data = Record<string, unknown>;
type Listener = (s: ReturnType<typeof snapshot>) => void;
const snapshot = (data: Data | undefined) => ({ exists: !!data, data: () => data, metadata: { fromCache: false } });
/** What whoever goes through the version has written. A newer version of it never takes that away. */
const theirs = (path: string) => /^studio\/(own|edits|profile|versions|clients|voice-)/.test(path);

const seeded = (async () => {
  const { version, rows } = (await (await fetch("./rows.json")).json()) as { version: string; rows: Record<string, Data> };
  if ((await get<string>("kept", "rows")) === version) return;
  for (const [path, data] of Object.entries(rows)) if (!theirs(path) || !(await get("rows", path))) await put("rows", path, data);
  await put("kept", "rows", version);
})();

const listeners = new Map<string, Set<Listener>>();
const others = new BroadcastChannel("ljuset-prov");
const read = async (path: string) => (await seeded, snapshot(await get<Data>("rows", path)));
const tell = (path: string) => void read(path).then((s) => listeners.get(path)?.forEach((l) => l(s)));
others.onmessage = (e: MessageEvent<string>) => tell(e.data);

const db = {
  doc: (path: string) => ({
    get: () => read(path),
    async set(data: Data) {
      await seeded;
      await put("rows", path, structuredClone(data));
      tell(path);
      others.postMessage(path);
    },
    onSnapshot(next: Listener) {
      const all = listeners.get(path) ?? new Set();
      listeners.set(path, all.add(next));
      void read(path).then(next);
      return () => void all.delete(next);
    },
  }),
};
const assets = {
  async upload(blob: Blob) {
    const id = crypto.randomUUID();
    await put("blobs", id, { bytes: await blob.arrayBuffer(), type: blob.type });
    return { id, url: `/_blob/${id}` };
  },
};
const downloads = {
  async save({ filename, data }: { filename: string; data: BlobPart }) {
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([data])), download: filename });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  },
};
const has: Record<string, unknown> = { db, assets, downloads };
// Pictures someone adds are found again by a worker that does nothing else.
void navigator.serviceWorker?.register("./minne.js").catch(() => {});
Object.assign(window, { TRY_AT: "./oversikt/", claude: { use: (name: string) => (name in has ? Promise.resolve(has[name]) : Promise.reject(new Error("not here"))) } });
