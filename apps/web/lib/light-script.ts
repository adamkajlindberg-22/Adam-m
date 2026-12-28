/**
 * Runs in <head> before anything is painted, so the page opens in the right light without a flash.
 * A compact twin of `lightPhase` in the domain package; `light-script.test.ts` holds them to the same answer.
 */
export function lightNow(ms: number): "dawn" | "day" | "dusk" | "night" {
  const r = Math.PI / 180;
  const d = ms / 864e5 - 10957.5;
  const g = (357.529 + 0.98560028 * d) * r;
  const q = 280.459 + 0.98564736 * d;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r;
  const e = 23.439 * r;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const dec = Math.asin(Math.sin(e) * Math.sin(l));
  const h = (280.46061837 + 360.98564736629 * d + 18.0686) * r - ra;
  const p = 59.3293 * r;
  const alt = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h)) / r;
  if (alt < -6) return "night";
  if (alt > 4) return "day";
  return Math.sin(h) < 0 ? "dawn" : "dusk";
}

export type Appearance = "auto" | "light" | "dark";
export const APPEARANCE_KEY = "ljuset.appearance.v1";

/** A light or dark the visitor has asked for wins over the time of day. */
export const lightScript = `(function(){var a;try{a=localStorage.getItem("${APPEARANCE_KEY}")}catch(e){}try{document.documentElement.dataset.light=a==="light"?"day":a==="dark"?"night":(${lightNow.toString()})(Date.now())}catch(e){}})()`;

/** Stands before the picture on a home that opens in a light of its own, so nothing flashes. */
export const openingScript = (light: string) => `(function(){try{var a=localStorage.getItem("${APPEARANCE_KEY}");if(a!=="light"&&a!=="dark")document.documentElement.dataset.light=${JSON.stringify(light)}}catch(e){}})()`;

/** The opening picture depends on the light, so the script also asks for the right one at once. */
export function heroPreloadScript(shots: Record<string, { srcSet: string; sizes: string }>): string {
  const data = JSON.stringify(shots).replace(/</g, "\\u003c");
  return `(function(s){var h=s[document.documentElement.dataset.light];if(!h)return;var l=document.createElement("link");l.rel="preload";l.as="image";l.imageSrcset=h.srcSet;l.imageSizes=h.sizes;l.fetchPriority="high";document.head.append(l)})(${data})`;
}
