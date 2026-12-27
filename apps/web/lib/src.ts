import { asset } from "./asset";
import type { Picture } from "@ljuset/domain";

export const srcOf = (p: Picture, width: number) => asset(`media/${p.path}-${p.widths.find((w) => w >= width) ?? p.widths.at(-1)}.webp`);
export const srcSetOf = (p: Picture) => p.widths.map((w) => `${asset(`media/${p.path}-${w}.webp`)} ${w}w`).join(", ");

/**
 * For a picture that fills the screen. A phone shows a tall cut of a wide picture, so it needs more
 * than its own width, but not the full height of the original: that would double the waiting time.
 */
export const fullScreen = (zoom = 1) => `(max-width: 48rem) ${Math.round(130 * zoom)}vw, (max-aspect-ratio: 3/2) ${Math.round(150 * zoom)}svh, ${Math.round(100 * zoom)}vw`;
