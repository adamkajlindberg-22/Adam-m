import { randomUUID } from "node:crypto";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import sharp, { type Sharp } from "sharp";
import { InputError, joinLabels, labelOf, labelsOfFilm, records, refusalOf, RefusedError, type FilmAsked, type FilmFile, type Hidden, type Library, type ModelResult, type PictureVersion, type Recipe, type StoredPicture } from "@ljuset/domain";
import { develop, drawLabel, drawTexts, drift, labelText, leaving, MOST_DRIFT, standIn, xmpOf, zip, type Pen, type Pixels } from "@ljuset/darkroom";
import type { Db } from "./db";
import type { Files } from "./files";
import { loadForStaff } from "./people";
import { PICTURES_STOP, spent } from "./ask";
import { widthsFor, type KeptPicture } from "./media";
import { ADAM_ID, openLibrary, runCommand } from "./studio";

/** The longest side anything is worked on in. More than any page shows, and still quick. */
const LONGEST = 3200;
let ready = false;
/** The portal's own letters, from the same files as the pages use. */
export function useFonts(folder: string) {
  if (ready) return;
  for (const [file, family] of [["sans-latin", "Instrument Sans"], ["sans-latin-ext", "Instrument Sans"], ["serif-latin", "Instrument Serif"], ["serif-latin-ext", "Instrument Serif"]] as const)
    if (!GlobalFonts.registerFromPath(`${folder}/${file}.woff2`, family)) throw new Error(`No letters in ${folder}`);
  ready = true;
}

/** Where the untouched original lies: under the source's own address, or under the id Adam's picture got. */
const originalOf = (id: string, p: KeptPicture) => (p.hash ? `originals/${id}-${p.hash}.bin` : `originals/${id}.bin`);

async function openPixels(bytes: Uint8Array, longest = LONGEST): Promise<Pixels> {
  const { data, info } = await sharp(bytes, { limitInputPixels: 120e6 }).rotate().toColourspace("srgb").resize({ width: longest, height: longest, fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) };
}
async function openOriginal(files: Files, library: Library, id: string): Promise<{ pixels: Pixels; kept: StoredPicture }> {
  const kept = library.media[id];
  if (!kept || library.versions[id]) throw new InputError("of");
  const bytes = await files.read(originalOf(id, kept));
  if (!bytes) throw new InputError("of");
  return { pixels: await openPixels(bytes), kept };
}
const openResult = async (files: Files, r: ModelResult) => {
  const bytes = await files.read(r.path);
  if (!bytes) throw new InputError("recipe.made.file");
  return openPixels(bytes);
};
const asSharp = (p: Pixels) => sharp(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.length), { raw: { width: p.width, height: p.height, channels: 4 } });

/** Draws the words and the label at the size the file will have, so that they can be read in the small ones too. */
async function finish(p: Pixels, width: number, recipe: Recipe, label: string | undefined): Promise<{ image: Sharp; mark?: [number, number] }> {
  const { data, info } = await asSharp(p).resize({ width }).raw().toBuffer({ resolveWithObject: true });
  const { texts } = recipe;
  let mark: [number, number] | undefined;
  let bytes: Uint8Array = data;
  if (texts || label) {
    const canvas = createCanvas(info.width, info.height);
    const pen = canvas.getContext("2d");
    const image = pen.createImageData(info.width, info.height);
    image.data.set(data);
    pen.putImageData(image, 0, 0);
    if (texts) drawTexts(pen as unknown as Pen, info.width, info.height, texts);
    if (label) mark = drawLabel(pen as unknown as Pen, info.width, info.height, label);
    bytes = new Uint8Array(pen.getImageData(0, 0, info.width, info.height).data.buffer);
  }
  return { image: sharp(bytes, { raw: { width: info.width, height: info.height, channels: 4 } }).removeAlpha(), mark };
}

/**
 * Makes a new version from the original and a recipe. The label is worked out here, from what is really done, and is drawn
 * into every file the pages can show. Whoever saves a picture from the portal gets the label with it.
 */
export async function makeVersion(o: { db: Db; files: Files; of: string; recipe: Recipe; title?: string; person?: string }): Promise<{ id: string; library: Library }> {
  const { db, files, of } = o;
  const person = o.person ?? ADAM_ID;
  const library = await openLibrary(db, person);
  const { pixels, kept } = await openOriginal(files, library, of);
  let recipe = o.recipe;
  let made: Pixels | undefined;
  let test = false;
  if (recipe.made) {
    // What the model was asked for is taken from what was kept then. What comes with the recipe is only believed about which it was.
    const result = library.results[recipe.made.file];
    if (!result || result.of !== of) throw new InputError("recipe.made.file");
    test = result.test;
    recipe = { ...recipe, made: { ...result.made, file: result.id, ...(test ? { test } : {}) } };
    const no = refusalOf(recipe);
    if (no) throw new RefusedError(no);
    made = await openResult(files, result);
  }
  const developed = develop(pixels, recipe, made);
  // What the original said about itself goes on being said.
  const label = joinLabels(kept.declared, labelOf(recipe));
  const id = `V-${randomUUID()}`;
  const path = `versions/${id.toLowerCase()}`;
  const xmp = label && xmpOf({ label, title: o.title, version: id });
  const widths = widthsFor(developed.width, true);
  let mark: [number, number] | undefined;
  for (const w of widths) {
    const done = await finish(developed, w, recipe, label && labelText(label, "sv"));
    mark = done.mark ?? mark;
    const image = done.image.webp({ quality: w >= 1600 ? 76 : 72, effort: 4, smartSubsample: true });
    await files.write(`media/${path}-${w}.webp`, await (xmp ? image.withXmp(xmp) : image).toBuffer());
  }
  const blur = await asSharp(developed).resize({ width: 20 }).webp({ quality: 40 }).toBuffer();
  const picture: StoredPicture = { path, width: developed.width, height: developed.height, widths, blur: `data:image/webp;base64,${blur.toString("base64")}`, ...(mark ? { mark: mark.map((v) => Math.round(v * 100) / 100) as [number, number] } : {}) };
  const version: PictureVersion = { id, of, base: kept.path, recipe, at: new Date().toISOString(), by: person, ...(label ? { label } : {}), ...(test ? { test } : {}) };
  return { id, library: await runCommand(db, { do: "version", version, picture }, person) };
}

/** A picture model, whichever it is. The rules around it stay where they are when the model is another. */
export interface PictureModel {
  name: string;
  /** The stand-in. What it makes can never be shown to a visitor. */
  test: boolean;
  /** What one picture costs at most, in kronor. Money is asked for before, not after. */
  price: number;
  make(asked: { picture: Uint8Array; made: ModelResult["made"] }): Promise<Uint8Array>;
}
export const standInModel: PictureModel = {
  name: "stand-in",
  test: true,
  price: 0,
  async make({ picture, made }) {
    const p = await openPixels(picture);
    const canvas = createCanvas(p.width, p.height);
    const pen = canvas.getContext("2d");
    const image = pen.createImageData(p.width, p.height);
    image.data.set(p.data);
    pen.putImageData(image, 0, 0);
    standIn(pen as unknown as Parameters<typeof standIn>[0], p.width, p.height, made, { title: "Testbild" });
    return canvas.toBuffer("image/jpeg", 88);
  },
};

export type NoPicture = "spent" | "moved";
export class ModelError extends Error {
  constructor(readonly why: NoPicture) {
    super(why);
  }
}
/**
 * Asks a model for furniture or for a possibility. What belongs to a person is covered before the picture leaves the portal,
 * and a picture that shows another room than the one it got is thrown away.
 */
export async function askModel(o: { db: Db; files: Files; of: string; made: ModelResult["made"]; hide?: Hidden[]; model?: PictureModel; person?: string }): Promise<{ id: string; library: Library }> {
  const { db, files, of, made } = o;
  const person = o.person ?? ADAM_ID;
  const model = o.model ?? standInModel;
  const no = refusalOf({ made: { ...made, file: "asked" }, hide: o.hide });
  if (no) throw new RefusedError(no);
  if (model.price > 0) {
    const { circle, money } = await db.as("portal_studio", async (q) => ({ circle: await loadForStaff(q), money: await spent(q) }), person);
    if (money.month + model.price > (circle.rules.ai?.monthly ?? 0) * PICTURES_STOP) throw new ModelError("spent");
  }
  const { pixels } = await openOriginal(files, await openLibrary(db, person), of);
  const covered = develop(pixels, { hide: o.hide });
  const sent = await asSharp(covered).removeAlpha().jpeg({ quality: 90 }).toBuffer();
  const bytes = await model.make({ picture: sent, made });
  if (model.price > 0) await db.as("portal_studio", (q) => q("insert into portal.ai_usage (user_id, kind, tokens, cost) values ($1, 'picture', $2::text::jsonb, $3::numeric)", [person, JSON.stringify({ model: model.name }), model.price.toFixed(5)]), person);
  const got = await openPixels(bytes);
  if (Math.abs(got.width / got.height - pixels.width / pixels.height) > 0.03 || drift(covered, got, made.area) > MOST_DRIFT) throw new ModelError("moved");
  const id = `M-${randomUUID()}`;
  // Outside the media folder: no address leads to it.
  const path = `results/${id.toLowerCase()}.jpg`;
  await files.write(path, await asSharp(got).removeAlpha().jpeg({ quality: 92 }).toBuffer());
  const result: ModelResult = { id, of, made, test: model.test, model: model.name, path, at: new Date().toISOString(), by: person };
  return { id, library: await runCommand(db, { do: "result", result }, person) };
}

const MOVIE = { mp4: [0x66, 0x74, 0x79, 0x70], webm: [0x1a, 0x45, 0xdf, 0xa3] };
/** Keeps a film that Adam's browser has put together. Which pictures are in it decides what must stand on it. */
export async function keepFilm(o: { db: Db; files: Files; bytes: Uint8Array; asked: FilmAsked; person?: string }): Promise<{ id: string; library: Library }> {
  const { db, files, bytes } = o;
  const { spoken: _s, ...asked } = o.asked;
  const person = o.person ?? ADAM_ID;
  const at = (from: number, signature: number[]) => signature.every((b, i) => bytes[from + i] === b);
  const type = at(4, MOVIE.mp4) ? "video/mp4" : at(0, MOVIE.webm) ? "video/webm" : undefined;
  if (!type) throw new InputError("file");
  const library = await openLibrary(db, person);
  const home = records(library).find((r) => r.stored.listing.id === asked.listingId);
  if (!home) throw new InputError("listingId");
  // Only the home's own pictures, and never one that waits for the seller's yes or that no real model has made.
  const own = new Set([...home.stored.listing.media, ...(home.edit?.pictures ?? [])].map((m) => m.id));
  const waiting = new Set(Object.values(home.edit?.waiting ?? {}));
  for (const id of asked.pictures) {
    const version = library.versions[id];
    if (!own.has(version?.of ?? id) || version?.test || waiting.has(id)) throw new InputError("pictures");
  }
  const id = `F-${randomUUID()}`;
  const path = `${id.toLowerCase()}.${type === "video/mp4" ? "mp4" : "webm"}`;
  await files.write(`films/${path}`, bytes);
  const film: FilmFile = { ...asked, id, path, type, size: bytes.length, said: labelsOfFilm(library, home.edit, asked).map((l) => l.what), at: new Date().toISOString(), by: person };
  return { id, library: await runCommand(db, { do: "film", film }, person) };
}

/**
 * All pictures of a home in one bundle, for the advertisement or for print. A picture that needs a label has it drawn in,
 * and it says so in the file and in the list of captions.
 */
export async function exportPictures(o: { files: Files; library: Library; listingId: string }): Promise<{ name: string; bytes: Uint8Array } | undefined> {
  const list = leaving(o.library, o.listingId);
  if (!list) return undefined;
  const out: { name: string; bytes: Uint8Array }[] = [];
  for (const { name, alt, label, drawn, version, picture } of list.pictures) {
    const bytes = await o.files.read(`media/${picture.path}-${picture.widths.at(-1)}.webp`);
    if (!bytes) continue;
    let image = sharp(bytes);
    if (label && !drawn) {
      const p = await openPixels(bytes, 4000);
      image = (await finish(p, p.width, {}, labelText(label, "sv"))).image;
    }
    image = image.jpeg({ quality: 90, mozjpeg: true });
    out.push({ name, bytes: await (label ? image.withXmp(xmpOf({ label, title: alt, version })) : image).toBuffer() });
  }
  if (!out.length) return undefined;
  return { name: list.name, bytes: zip([...out, { name: "bildtexter.csv", bytes: new TextEncoder().encode(list.captions) }]) };
}
