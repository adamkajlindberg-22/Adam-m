import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import sharp from "sharp";

export interface StoredMedia {
  /** Below /media, without size and extension. */
  path: string;
  width: number;
  height: number;
  widths: number[];
  /** A 20 px version shown while the picture loads. */
  blur: string;
  hash: string;
}
export type Manifest = Record<string, StoredMedia>;

const WIDTHS = [480, 960, 1600];
const WIDE = 2560;

export interface MediaJob {
  id: string;
  url: string;
  path: string;
  /** Shown full screen somewhere, so it also gets a large version. */
  wide: boolean;
  lossless: boolean;
}

/** Downloads each original once, never changes it, and writes the sizes the portal serves. */
export async function storeMedia(job: MediaJob, originals: string, publicDir: string, known?: StoredMedia): Promise<StoredMedia> {
  const hash = createHash("sha256").update(job.url).digest("hex").slice(0, 16);
  const file = join(originals, `${job.id}-${hash}.bin`);
  if (!existsSync(file)) {
    const res = await fetch(job.url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) throw new Error(`${res.status} for picture ${job.id}`);
    await mkdir(originals, { recursive: true });
    await writeFile(`${file}.part`, Buffer.from(await res.arrayBuffer()));
    await rename(`${file}.part`, file);
  }
  const source = await readFile(file);
  const { width, height } = await sharp(source).metadata();
  const widths = [...WIDTHS, ...(job.wide ? [WIDE] : [])].filter((w) => w < width);
  if (!widths.length || (width <= (job.wide ? WIDE : WIDTHS.at(-1)!) && widths.at(-1)! < width * 0.9)) widths.push(width);
  const out = (w: number) => join(publicDir, `${job.path}-${w}.webp`);
  if (known?.hash === hash && known.widths.join() === widths.join() && widths.every((w) => existsSync(out(w)))) return known;

  await mkdir(dirname(out(1)), { recursive: true });
  for (const w of widths) {
    const img = sharp(source).resize({ width: w });
    await (job.lossless ? img.webp({ lossless: true }) : img.webp({ quality: w >= 1600 ? 72 : 76, smartSubsample: true })).toFile(out(w));
  }
  const blur = await sharp(source).resize({ width: 20 }).webp({ quality: 40 }).toBuffer();
  return { path: job.path, width, height, widths, blur: `data:image/webp;base64,${blur.toString("base64")}`, hash };
}
