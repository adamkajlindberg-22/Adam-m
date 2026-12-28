import { applyCommand, buildPortal, englishOf, labelsOfFilm, mayFilm, readFilmAsked, records, same, shortPortal, translatePortal, type Library, type StoredPicture, type StudioCommand } from "@ljuset/domain";
import { ENTRANCE, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import { StudioError, type StudioGateway } from "@/studio/gateway";
import { exportHere, makeHere, standInHere } from "./darkroom";
import { fromParts, PARTS, toParts, type Part, type Parts } from "./parts";

interface Snapshot {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
  metadata: { fromCache: boolean };
}
export interface Db {
  doc(path: string): {
    get(): Promise<Snapshot>;
    set(data: object): Promise<void>;
    onSnapshot(next: (s: Snapshot) => void, error?: (e: unknown) => void): () => void;
  };
}
export interface Assets {
  upload(blob: Blob): Promise<{ id: string; url: string }>;
}
declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
    /** The way back to the overview, in the version that lies behind a lock on a page of its own. */
    TRY_AT?: string;
  }
}
export const use = <T,>(name: string) => (window.claude ? window.claude.use(name).catch(() => null) : Promise.resolve(null)) as Promise<T | null>;
export const database = () => use<Db>("db");

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** What is stored right now. A copy from an earlier visit is not enough to build an edit on. */
async function read(db: Db, part: Part): Promise<Record<string, unknown> | undefined> {
  for (let n = 0; n < 12; n++) {
    const snap = await db.doc(`studio/${part}`).get();
    if (!snap.metadata.fromCache) return snap.data();
    await wait(500);
  }
  throw new StudioError("network");
}
async function readAll(db: Db): Promise<Parts> {
  const all = await Promise.all(PARTS.map(async (p) => [p, await read(db, p)] as const));
  return Object.fromEntries(all);
}
/** Someone else's rows look as if they were not there, so this is also the question of whose Studio it is. */
export const isOwner = async (db: Db) => !!(await read(db, "source"));

export function storeGateway(db: Db): Pick<StudioGateway, "load" | "send" | "upload" | "develop" | "keepFilm" | "mostFilm" | "askModel" | "result" | "exportPictures"> {
  /** Where the pictures from the stand-in lie, as they were last read. */
  let results: Library["results"] = {};
  const change = async (work: (library: Library) => Library): Promise<Library> => {
    try {
      const parts = await readAll(db);
      if (!parts.source) throw new StudioError("network");
      const before = toParts(fromParts(parts));
      const after = work(fromParts(parts));
      results = after.results;
      const next = toParts(after);
      for (const p of ["versions", "own", "edits", "profile"] as const) if (!same(before[p], next[p])) await db.doc(`studio/${p}`).set(next[p]);
      return after;
    } catch (e) {
      throw e instanceof StudioError ? e : new StudioError("network");
    }
  };
  const show = async (library: Library) => {
    // Everyone who can open the link can read these rows, so they hold no more than a visitor sees.
    const sv = shortPortal(buildPortal(library, ENTRANCE));
    const shown = { sv, en: translatePortal(sv, englishOf(library, OVERRIDES_IN_ENGLISH)) };
    // Through JSON, because the store refuses what JSON leaves out.
    await Promise.all(Object.entries(shown).map(([locale, portal]) => db.doc(`shown/${locale}`).set(JSON.parse(JSON.stringify({ portal })))));
  };
  const assets = async () => (await use<Assets>("assets")) ?? Promise.reject(new StudioError("network"));
  const keep = (command: StudioCommand) => change((l) => JSON.parse(JSON.stringify(applyCommand(l, command, new Date().toISOString()))));
  return {
    async develop(asked) {
      const { version, picture, blob } = await makeHere(await change((l) => l), asked);
      return { id: version.id, library: await keep({ do: "version", version, picture: { ...picture, path: await store(await assets(), blob) } }) };
    },
    mostFilm: 30e6,
    async keepFilm(asked, film) {
      const { spoken: _s, ...about } = readFilmAsked(asked);
      const library = await change((l) => l);
      const home = records(library).find((r) => r.stored.listing.id === about.listingId);
      if (!home || !mayFilm(library, home, about.pictures)) throw new StudioError("input");
      const id = `F-${crypto.randomUUID()}`;
      const path = await store(await assets(), film);
      return { id, library: await keep({ do: "film", film: { ...about, id, path, type: film.type === "video/webm" ? "video/webm" : "video/mp4", size: film.size, said: labelsOfFilm(library, home.edit, about).map((l) => l.what), at: new Date().toISOString(), by: "adam" } }) };
    },
    async askModel(asked) {
      const { result, blob } = await standInHere(await change((l) => l), asked);
      return { id: result.id, library: await keep({ do: "result", result: { ...result, path: await store(await assets(), blob) } }) };
    },
    result: (id) => results[id]?.path ?? "",
    exportPictures: async (id) => exportHere(await change((l) => l), id),
    load: () => change((l) => l),
    async send(command) {
      const library = await change((l) => JSON.parse(JSON.stringify(applyCommand(l, command, new Date().toISOString()))));
      await show(library).catch(() => Promise.reject(new StudioError("network")));
      return library;
    },
    async upload(file, kind) {
      const assets = await use<Assets>("assets");
      if (!assets) throw new StudioError("network");
      const id = `ADAM-${crypto.randomUUID()}`;
      if (kind === "document") {
        if ((await file.slice(0, 5).text()) !== "%PDF-") throw new StudioError("file");
        if (file.size > 32e6) throw new StudioError("large");
        const kept = await store(assets, new Blob([file], { type: "application/pdf" }));
        const document = { path: kept, size: file.size, hash: id.slice(5, 21) };
        await change((l) => applyCommand(l, { do: "document", id, document }, new Date().toISOString()));
        return { id, document };
      }
      const { blob, ...picture } = await shrink(file, kind === "floorplan");
      const made = { ...picture, path: await store(assets, blob) };
      await change((l) => applyCommand(l, { do: "picture", id, picture: made }, new Date().toISOString()));
      return { id, picture: made };
    },
  };
}
const store = async (assets: Assets, blob: Blob) => {
  const kept = await assets.upload(blob).catch(() => Promise.reject(new StudioError("network")));
  return `/_blob/${kept.id}`;
};

/** Turned upright, made small enough for a page and freed from what the camera wrote. */
export async function shrink(file: File, plan: boolean): Promise<Omit<StoredPicture, "path"> & { blob: Blob }> {
  if (file.size > 40e6) throw new StudioError("large");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => Promise.reject(new StudioError("file")));
  const draw = (most: number) => {
    const scale = Math.min(1, most / Math.max(bitmap.width, bitmap.height));
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) });
    const pen = canvas.getContext("2d")!;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  const full = draw(2000);
  const blob = await new Promise<Blob | null>((done) => full.toBlob(done, plan ? "image/png" : "image/jpeg", 0.85));
  if (!blob) throw new StudioError("file");
  return { blob, width: full.width, height: full.height, widths: [full.width], blur: draw(20).toDataURL("image/jpeg", 0.4) };
}
