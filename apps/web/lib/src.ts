import { asset } from "./asset";
import type { Picture } from "@ljuset/domain";

type Sizes = Pick<Picture, "path" | "widths">;
/** A path that starts with a slash is complete and has one size. */
const file = (p: Sizes, width: number) => (p.path.startsWith("/") ? p.path : asset(`media/${p.path}-${width}.webp`));
/** The address of one of our own films. */
export const filmSrc = (path: string) => (path.startsWith("/") ? path : asset(`film/${path}`));
export const srcOf = (p: Sizes, width: number) => file(p, p.widths.find((w) => w >= width) ?? p.widths.at(-1)!);
export const srcSetOf = (p: Sizes) => p.widths.map((w) => `${file(p, w)} ${w}w`).join(", ");

/**
 * For a picture that fills the screen. A phone shows a tall cut of a wide picture, so it needs more
 * than its own width, but not the full height of the original: that would double the waiting time.
 */
export const fullScreen = (zoom = 1) => `(max-width: 48rem) ${Math.round(130 * zoom)}vw, (max-aspect-ratio: 3/2) ${Math.round(150 * zoom)}svh, ${Math.round(100 * zoom)}vw`;
