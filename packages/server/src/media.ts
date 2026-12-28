import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { ACCORDING_TO_FILE, type PictureLabel, type StoredDocument, type StoredPicture } from "@ljuset/domain";
import { declaredIn } from "@ljuset/darkroom";
import type { Files } from "./files";

const WIDTHS = [480, 768, 960, 1600];
const WIDE = 2560;
const MAX_PICTURE = 40e6;
const MAX_DOCUMENT = 60e6;

/** What is stored about a picture: the page needs all but the hash, which tells a replaced picture from the same one. */
export type KeptPicture = StoredPicture & { hash?: string };

export interface MediaJob {
  id: string;
  url: string;
  path: string;
  /** Shown full screen somewhere, so it also gets a large version. */
  wide: boolean;
  lossless: boolean;
}

const hashOf = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex").slice(0, 16);

async function download(url: string, type: string, limit: number): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  const got = res.headers.get("content-type") ?? "";
  if (!res.ok || !got.startsWith(type)) throw new Error(`${res.status} ${got}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > limit) throw new Error(`${bytes.length} bytes is too large`);
  return bytes;
}

export const widthsFor = (width: number, wide: boolean) => {
  const widths = [...WIDTHS, ...(wide ? [WIDE] : [])].filter((w) => w < width);
  if (!widths.length || (width <= (wide ? WIDE : WIDTHS.at(-1)!) && widths.at(-1)! < width * 0.9)) widths.push(width);
  return widths;
};

/** Turned the way the camera was held, and without what the camera wrote about place and time. */
async function writeSizes(files: Files, original: Uint8Array, path: string, wide: boolean, lossless: boolean): Promise<StoredPicture> {
  const { data, info } = await sharp(original, { limitInputPixels: 120e6 }).rotate().toColourspace("srgb").png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
  const widths = widthsFor(info.width, wide);
  for (const w of widths) {
    const img = sharp(data).resize({ width: w });
    await files.write(`media/${path}-${w}.webp`, await (lossless ? img.webp({ lossless: true }) : img.webp({ quality: w >= 1600 ? 72 : 70, effort: 6, smartSubsample: true })).toBuffer());
  }
  const blur = await sharp(data).resize({ width: 20 }).webp({ quality: 40 }).toBuffer();
  return { path, width: info.width, height: info.height, widths, blur: `data:image/webp;base64,${blur.toString("base64")}` };
}

/** The label a file brings with it. One of the portal's own is known again, and gets back what stood on it. */
function declaredBy(bytes: Uint8Array, known: (version: string) => PictureLabel | undefined = () => undefined): { declared?: PictureLabel } {
  const said = declaredIn(bytes);
  return said ? { declared: (said.version && known(said.version)) || { ...ACCORDING_TO_FILE, ai: said.ai } } : {};
}

/** Downloads each original once, never changes it, and writes the sizes the portal serves. */
export async function keepPicture(job: MediaJob, files: Files, known?: KeptPicture): Promise<KeptPicture> {
  const hash = hashOf(job.url);
  if (known?.hash === hash && known.widths.join() === widthsFor(known.width, job.wide).join()) {
    const there = await Promise.all(known.widths.map((w) => files.has(`media/${known.path}-${w}.webp`)));
    if (there.every(Boolean)) return known;
  }
  const original = `originals/${job.id}-${hash}.bin`;
  let bytes: Uint8Array | undefined = await files.read(original);
  if (!bytes) {
    bytes = await download(job.url, "image/", MAX_PICTURE);
    await files.write(original, bytes);
  }
  // A picture that replaces another gets a new address, because browsers keep the old one for a year.
  const path = known && known.hash !== hash ? `${job.path}-${hash.slice(0, 6)}` : (known?.path ?? job.path);
  return { ...(await writeSizes(files, bytes, path, job.wide, job.lossless)), ...declaredBy(bytes), hash };
}

const isPdf = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes.subarray(0, 5)) === "%PDF-";

export async function keepDocument(doc: { id: string; url: string; changedAt?: string }, files: Files, known?: StoredDocument): Promise<StoredDocument> {
  const hash = hashOf(`${doc.url} ${doc.changedAt ?? ""}`);
  if (known?.hash === hash && (await files.has(`documents/${known.path}`))) return known;
  const bytes = await download(doc.url, "application/pdf", MAX_DOCUMENT);
  if (!isPdf(bytes)) throw new Error("not a PDF");
  const path = `${doc.id.toLowerCase().replace(/[^a-z0-9_-]/g, "-")}-${hash.slice(0, 6)}.pdf`;
  await files.write(`documents/${path}`, bytes);
  return { path, size: bytes.length, hash };
}

/** A picture Adam adds himself. The original is kept beside the sizes, as for every other picture. */
export async function addPicture(bytes: Uint8Array, files: Files, plan: boolean, known?: (version: string) => PictureLabel | undefined): Promise<{ id: string; picture: StoredPicture }> {
  const id = `ADAM-${randomUUID()}`;
  const picture = { ...(await writeSizes(files, bytes, `adam/${id.toLowerCase()}`, true, plan)), ...declaredBy(bytes, known) };
  await files.write(`originals/${id}.bin`, bytes);
  return { id, picture };
}

/** A document Adam adds himself. Only PDF, which every phone can open. */
export async function addDocument(bytes: Uint8Array, files: Files): Promise<{ id: string; document: StoredDocument }> {
  if (!isPdf(bytes)) throw new Error("not a PDF");
  const id = `ADAM-${randomUUID()}`;
  const path = `${id.toLowerCase()}.pdf`;
  await files.write(`documents/${path}`, bytes);
  return { id, document: { path, size: bytes.length, hash: hashOf(bytes) } };
}
