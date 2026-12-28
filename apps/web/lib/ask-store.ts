"use client";

/** What someone was about to ask when they left for the page with the answers. Read once, by that page. */
export interface Handed {
  question?: string;
  /** The home they stood at. */
  here?: string;
}
let handed: Handed | undefined;
export const askAbout = (next: Handed) => void (handed = next);
export const takeHanded = (): Handed | undefined => {
  const now = handed;
  handed = undefined;
  return now;
};
