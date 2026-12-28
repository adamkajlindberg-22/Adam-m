import { joinLabels, labelOf, refusalOf, tidy, type Library, type ModelResult, type PictureVersion, type StoredPicture } from "@ljuset/domain";
import { develop, drawLabel, labelText, leaving, standIn, xmpInJpeg, xmpOf, zip } from "@ljuset/darkroom";
import { StudioError, type AskModel, type Develop } from "@/studio/gateway";
import { canvasOf, lettersReady, openStored, put, readPixels } from "@/studio/workshop/pixels";
import { srcOf } from "@/lib/src";

/** The same work as the server does, on the copies the test link has. */
const LONGEST = 2000;
const ADAM = "adam";

async function jpeg(canvas: HTMLCanvasElement, xmp?: string): Promise<Uint8Array<ArrayBuffer>> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
  if (!blob) throw new StudioError("file");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return (xmp ? xmpInJpeg(bytes, xmp) : bytes) as Uint8Array<ArrayBuffer>;
}
const asBlob = (bytes: Uint8Array<ArrayBuffer>) => new Blob([bytes], { type: "image/jpeg" });
const open = (p: StoredPicture | undefined) => (p ? openStored(p, LONGEST).catch(() => Promise.reject(new StudioError("network"))) : Promise.reject(new StudioError("input")));

export async function makeHere(library: Library, { of, recipe: asked, title }: Develop) {
  const kept = library.media[of];
  const original = await open(kept);
  let recipe = tidy(asked);
  const result = recipe.made && library.results[recipe.made.file];
  if (recipe.made && result?.of !== of) throw new StudioError("input");
  if (result) recipe = { ...recipe, made: { ...result.made, file: result.id, test: true } };
  if (refusalOf(recipe)) throw new StudioError("refused");
  const made = result && (await readPixels(result.path, LONGEST).catch(() => Promise.reject(new StudioError("network"))));
  const label = joinLabels(kept!.declared, labelOf(recipe));
  const id = `V-${crypto.randomUUID()}`;
  await lettersReady();
  const done = develop(original, recipe, made);
  const canvas = canvasOf(done.width, done.height);
  const mark = put(canvas, done, recipe, label);
  const blur = canvasOf(20, Math.max(1, Math.round((20 * done.height) / done.width)));
  blur.getContext("2d")!.drawImage(canvas, 0, 0, blur.width, blur.height);
  const version: PictureVersion = { id, of, base: kept!.path, recipe, at: new Date().toISOString(), by: ADAM, ...(label ? { label } : {}), ...(result ? { test: true } : {}) };
  const picture: Omit<StoredPicture, "path"> = { width: done.width, height: done.height, widths: [done.width], blur: blur.toDataURL("image/jpeg", 0.4), ...(mark ? { mark: mark.map((v) => Math.round(v * 100) / 100) as [number, number] } : {}) };
  return { version, picture, blob: asBlob(await jpeg(canvas, label && xmpOf({ label, title, version: id }))) };
}

export async function standInHere(library: Library, { of, made, hide }: AskModel): Promise<{ result: Omit<ModelResult, "path"> & { path: string }; blob: Blob }> {
  if (refusalOf({ made: { ...made, file: "asked" }, hide })) throw new StudioError("refused");
  const covered = develop(await open(library.media[of]), { hide });
  const canvas = canvasOf(covered.width, covered.height);
  put(canvas, covered);
  await lettersReady();
  standIn(canvas.getContext("2d")!, canvas.width, canvas.height, made, { title: "Testbild" });
  return { result: { id: `M-${crypto.randomUUID()}`, of, made, test: true, model: "stand-in", path: "", at: new Date().toISOString(), by: ADAM }, blob: asBlob(await jpeg(canvas)) };
}

export async function exportHere(library: Library, listingId: string): Promise<{ name: string; blob: Blob }> {
  const list = leaving(library, listingId);
  if (!list) throw new StudioError("input");
  await lettersReady();
  const out: { name: string; bytes: Uint8Array }[] = [];
  for (const { name, alt, label, drawn, version, picture } of list.pictures) {
    const image = new Image();
    image.src = srcOf(picture, 4000);
    await image.decode().catch(() => Promise.reject(new StudioError("network")));
    const canvas = canvasOf(image.naturalWidth, image.naturalHeight);
    const pen = canvas.getContext("2d")!;
    pen.drawImage(image, 0, 0);
    if (label && !drawn) drawLabel(pen, canvas.width, canvas.height, labelText(label, "sv"));
    out.push({ name, bytes: await jpeg(canvas, label && xmpOf({ label, title: alt, version })) });
  }
  const bytes = zip([...out, { name: "bildtexter.csv", bytes: new TextEncoder().encode(list.captions) }]) as Uint8Array<ArrayBuffer>;
  return { name: list.name, blob: new Blob([bytes], { type: "application/zip" }) };
}
