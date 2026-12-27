import { STOCKHOLM, sunPosition, type GeoPoint } from "./sun";

export const LIGHT_PHASES = ["dawn", "day", "dusk", "night"] as const;
export type LightPhase = (typeof LIGHT_PHASES)[number];

/** Civil twilight starts and ends here; darker than this reads as night. */
export const NIGHT_BELOW = -6;
/** Low sun: warm light and long shadows. At noon in late December Stockholm only reaches about 7 degrees. */
export const DAY_ABOVE = 4;

export function lightPhase(date: Date, at: GeoPoint = STOCKHOLM): LightPhase {
  const now = sunPosition(date, at);
  if (now.altitude < NIGHT_BELOW) return "night";
  if (now.altitude > DAY_ABOVE) return "day";
  return now.bearing < 180 ? "dawn" : "dusk";
}

/**
 * Which two rendered lights to blend, and how much of the second.
 * Continuous over the day so dragging the sun never jumps.
 */
export function lightBlend(date: Date, at: GeoPoint = STOCKHOLM): { from: LightPhase; to: LightPhase; mix: number } {
  const { altitude, bearing } = sunPosition(date, at);
  const low: LightPhase = bearing < 180 ? "dawn" : "dusk";
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const step = (a: number, b: number) => smooth(Math.min(1, Math.max(0, (altitude - a) / (b - a))));
  if (altitude < 0) return { from: "night", to: low, mix: step(-7, -2) };
  return { from: low, to: "day", mix: step(2, 6) };
}
