import type { Light, Shape } from "@ljuset/domain";
import { brightness, clamp, field, LIGHT, luma, shrink, spread, toLight, type Pixels } from "./pixels";

/** How a picture looks as a whole: how bright, and how warm and how green what ought to be grey is. */
export interface Look {
  /** Stored brightness at the 5th, 50th and 98th hundredth. */
  dark: number;
  middle: number;
  bright: number;
  /** How much of the picture is burnt out. */
  burnt: number;
  warmth: number;
  tint: number;
}

export function lookOf(p: Pixels): Look {
  const { data: d } = shrink(p, 256);
  const seen: number[] = [];
  let [r, g, b, n] = [0, 0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    const [cr, cg, cb] = [d[i]!, d[i + 1]!, d[i + 2]!];
    const l = luma(cr, cg, cb);
    seen.push(l / 255);
    const most = Math.max(cr, cg, cb);
    // Walls, ceilings and white doors tell what the light is like. A red sofa does not, and nor does a burnt out window.
    if (l < 40 || most > 250 || (most - Math.min(cr, cg, cb)) / most > 0.42) continue;
    r += LIGHT[cr]!;
    g += LIGHT[cg]!;
    b += LIGHT[cb]!;
    n++;
  }
  seen.sort((x, y) => x - y);
  const at = (share: number) => seen[Math.min(seen.length - 1, Math.floor(seen.length * share))] ?? 0;
  const enough = n > seen.length * 0.05;
  return { dark: at(0.05), middle: at(0.5), bright: at(0.98), burnt: seen.filter((v) => v > 0.985).length / Math.max(1, seen.length), warmth: enough ? Math.log(r / b) : 0, tint: enough ? Math.log(g / Math.sqrt(r * b)) : 0 };
}

const step = (v: number, most: number) => Math.round(clamp(v, -most, most) * 100) || 0;

/** What brings one look to another. Never more than what still shows the home as it is. */
function towards(from: Look, to: Pick<Look, "middle" | "warmth" | "tint">, share: number): Pick<Light, "exposure" | "warmth" | "tint"> {
  const q = Math.exp((to.warmth - from.warmth) * share);
  const t = Math.exp((from.tint - to.tint) * share);
  return {
    exposure: step((Math.log2(toLight(to.middle) / Math.max(0.002, toLight(from.middle))) / 1.5) * share, 0.4),
    warmth: step((q - 1) / (0.25 + 0.28 * q), 0.5),
    tint: step((1 - 1 / t) / 0.15, 0.3),
  };
}

/** A daylit room: bright, with a trace of warmth. */
const GOOD = { middle: 0.6, warmth: 0.05, tint: 0 };

/** A careful first suggestion for one picture. What is good already is left as it is, so an empty answer is an answer. */
export function autoLight(p: Pixels): Light {
  const look = lookOf(p);
  const { exposure = 0, warmth = 0, tint = 0 } = towards(look, GOOD, 0.6);
  // A bright picture is a bright room, and is not made darker. A lean in the colour that one hardly sees is the light itself.
  const lifted = look.middle < 0.54 ? exposure : 0;
  const next: Light = {
    exposure: lifted,
    shadows: look.dark < 0.1 ? step((0.13 - look.dark) * 3, 0.4) : 0,
    highlights: look.burnt > 0.03 ? -Math.round(clamp(look.burnt * 300, 15, 45)) : 0,
    contrast: look.bright - look.dark < 0.6 ? 15 : 0,
    warmth: Math.abs(look.warmth - GOOD.warmth) > 0.14 ? warmth : 0,
    tint: Math.abs(look.tint) > 0.05 ? tint : 0,
  };
  return Object.fromEntries(Object.entries(next).filter(([, v]) => v));
}

/** The same style on another picture: the same curve and colour, and as much light and warmth as it takes to look alike. */
export function likeThis(p: Pixels, style: Light, goal: Look): Light {
  const own = towards(lookOf(p), goal, 0.8);
  return { ...style, ...own, exposure: Math.round(((own.exposure ?? 0) + (style.exposure ?? 0)) / 2) };
}

/**
 * Finds how far the camera leaned. Door frames, corners and cupboards stand upright in every home, so the tilt and the lean
 * that make the most of their edges upright are the right ones. Finds nothing where there is nothing to go by.
 */
export function autoShape(p: Pixels): Shape {
  // Softened, because a thin line drawn in steps looks more upright than it is.
  const small = spread(spread(brightness(shrink(p, 640)), 1), 1);
  const { width: w, height: h, data: d } = small;
  const COLUMNS = 24;
  const LEANS = 121;
  const MOST = 0.16;
  const votes = field(COLUMNS, LEANS);
  let all = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const o = y * w + x;
      const gx = d[o + 1 - w]! + 2 * d[o + 1]! + d[o + 1 + w]! - d[o - 1 - w]! - 2 * d[o - 1]! - d[o - 1 + w]!;
      const gy = d[o + w - 1]! + 2 * d[o + w]! + d[o + w + 1]! - d[o - w - 1]! - 2 * d[o - w]! - d[o - w + 1]!;
      const strong = Math.hypot(gx, gy);
      if (strong < 0.12 || Math.abs(gy) > Math.abs(gx) * MOST) continue;
      // An edge that leans to the right going down has its slope across the other way.
      const lean = -gy / gx;
      const c = Math.floor((x / w) * COLUMNS);
      const l = Math.round(((lean / MOST + 1) / 2) * (LEANS - 1));
      votes.data[l * COLUMNS + c]! += Math.min(0.6, strong);
      all += Math.min(0.6, strong);
    }
  if (all < w * h * 0.002) return {};
  const a = w / h;
  const score = (tilt: number, k: number) => {
    let sum = 0;
    for (let c = 0; c < COLUMNS; c++) {
      const x = ((c + 0.5) / COLUMNS - 0.5) * 2 * a;
      // What lens.toOriginal does to an upright line at this place.
      const lean = Math.tan((tilt * Math.PI) / 180) - k * x;
      const at = ((lean / MOST + 1) / 2) * (LEANS - 1);
      for (let l = Math.max(0, Math.floor(at - 4)); l <= Math.min(LEANS - 1, Math.ceil(at + 4)); l++) sum += votes.data[l * COLUMNS + c]! * Math.exp(-(((l - at) / 1.6) ** 2));
    }
    return sum;
  };
  const still = score(0, 0);
  let best = { tilt: 0, vertical: 0, sum: still };
  let total = 0;
  let tried = 0;
  for (let tilt = -5; tilt <= 5; tilt += 0.2)
    for (let vertical = -30; vertical <= 30; vertical += 2) {
      const sum = score(tilt, (vertical / 100) * 0.45);
      total += sum;
      tried++;
      if (sum > best.sum) best = { tilt, vertical, sum };
    }
  // A picture that stands straight is left alone, and so is one where the edges do not agree.
  if (best.sum < still * 1.15 || best.sum < (total / tried) * 1.6) return {};
  return { tilt: Math.round(best.tilt * 10) / 10, vertical: best.vertical };
}

/** Ready looks for a home. Each is a small lean from the careful suggestion, so the room keeps its own colours. */
export const LOOKS = {
  clear: { contrast: 10, saturation: 4 },
  warm: { warmth: 12, highlights: -6 },
  cool: { warmth: -12 },
  soft: { contrast: -12, shadows: 14, highlights: -8 },
} as const satisfies Record<string, Light>;
export type LookName = keyof typeof LOOKS;
export function styled(p: Pixels, name: LookName): Light {
  const next: Light = { ...autoLight(p) };
  for (const [key, by] of Object.entries(LOOKS[name]) as [keyof Light, number][]) next[key] = clamp((next[key] ?? 0) + by, -60, 60);
  return next;
}
