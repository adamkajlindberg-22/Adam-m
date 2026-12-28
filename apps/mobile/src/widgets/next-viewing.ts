import type { Shown } from "./shown";

/** A browser has no home screen to put anything on. */
export const show = (_now: Shown, _after: { at: Date; shown: Shown }[]): void => {};
