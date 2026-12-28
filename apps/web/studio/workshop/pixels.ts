"use client";
import { useEffect, useState } from "react";
import type { Bilingual, PictureLabel, Recipe, StoredPicture } from "@ljuset/domain";
import { develop, drawLabel, drawTexts, labelText, shrink, type Pixels } from "@ljuset/darkroom";
import { srcOf } from "@/lib/src";

/** How large a picture is worked on in the browser. The server works on the whole one. */
const LARGE = 1100;

export const canvasOf = (width: number, height: number) => Object.assign(document.createElement("canvas"), { width, height });
/** A picture as points. `address` is given for a picture that is not among the home's own. */
export async function readPixels(address: string, longest: number): Promise<Pixels> {
  const image = new Image();
  image.decoding = "async";
  image.src = address;
  await image.decode();
  const scale = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = canvasOf(Math.max(1, Math.round(image.naturalWidth * scale)), Math.max(1, Math.round(image.naturalHeight * scale)));
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data, width, height } = pen.getImageData(0, 0, canvas.width, canvas.height);
  return { width, height, data };
}
export const openStored = (p: StoredPicture, longest = LARGE) => readPixels(srcOf(p, longest), longest);

export type Negative = { status: "waiting" } | { status: "failed" } | { status: "ready"; pixels: Pixels };
/** The original, ready to work on. */
export function useNegative(p: StoredPicture | undefined, longest = LARGE): Negative {
  const [found, setFound] = useState<{ path?: string; is: Negative }>({ is: { status: "waiting" } });
  const path = p?.path;
  useEffect(() => {
    if (!p) return;
    let on = true;
    openStored(p, longest).then(
      (pixels) => on && setFound({ path, is: { status: "ready", pixels } }),
      () => on && setFound({ path, is: { status: "failed" } }),
    );
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the path is the picture
  }, [path, longest]);
  return found.path === path ? found.is : { status: "waiting" };
}

/** The letters must be there before anything is written on a picture. */
export const lettersReady = () => Promise.all([document.fonts.load('400 20px "Instrument Sans"'), document.fonts.load('400 20px "Instrument Serif"')]).then(() => undefined, () => undefined);

export function put(canvas: HTMLCanvasElement, p: Pixels, recipe: Pick<Recipe, "texts"> = {}, label?: PictureLabel, locale: keyof Bilingual = "sv"): [number, number] | undefined {
  if (canvas.width !== p.width || canvas.height !== p.height) Object.assign(canvas, { width: p.width, height: p.height });
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0);
  if (recipe.texts) drawTexts(pen, p.width, p.height, recipe.texts);
  return label && drawLabel(pen, p.width, p.height, labelText(label, locale));
}

/** Sizes to work in while something is dragged. A slow phone falls to the size it can keep up with. */
const STEPS = [760, 560, 420, 300];
let step = 0;
export function quickly(p: Pixels, recipe: Recipe, made?: Pixels): Pixels {
  const longest = STEPS[step]!;
  const from = performance.now();
  const done = develop(small(p, longest), recipe, made && small(made, longest));
  const took = performance.now() - from;
  if (took > 45 && step < STEPS.length - 1) step++;
  else if (took < 12 && step > 0) step--;
  return done;
}
const copies = new WeakMap<Pixels, Map<number, Pixels>>();
export function small(p: Pixels, longest: number): Pixels {
  const kept = copies.get(p) ?? new Map<number, Pixels>();
  copies.set(p, kept);
  if (!kept.has(longest)) kept.set(longest, shrink(p, longest));
  return kept.get(longest)!;
}
