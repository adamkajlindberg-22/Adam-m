import type { Light } from "@ljuset/domain";
import { brightness, clamp, field, fromLight, LIGHT, luma, mix, rowReader, shrink, smooth, spread, type Pixels } from "./pixels";

const STOPS = 1.5;
/** Red and blue lean against each other, and green against both. Brightness stays as it was. */
export function balance(warmth: number, tint: number): [number, number, number] {
  const r = 1 + 0.25 * warmth;
  const g = 1 - 0.15 * tint;
  const b = 1 - 0.28 * warmth;
  const l = luma(r, g, b);
  return [r / l, g / l, b / l];
}

/**
 * Light and colour over the whole picture. Shadows and highlights are found in a blurred copy that keeps its edges,
 * so that a dark corner is lifted as a whole and the pattern of the floor in it is left alone.
 */
export function light(p: Pixels, settings: Light): void {
  const at = (k: keyof Light) => (settings[k] ?? 0) / 100;
  const [exposure, contrast, highlights, shadows, warmth, tint, saturation] = [at("exposure"), at("contrast"), at("highlights"), at("shadows"), at("warmth"), at("tint"), at("saturation")];
  if (![exposure, contrast, highlights, shadows, warmth, tint, saturation].some(Boolean)) return;
  const [gr, gg, gb] = balance(warmth, tint).map((g) => g * 2 ** (exposure * STOPS)) as [number, number, number];

  // What a point is multiplied by, from how bright its surroundings are.
  const local = shadows || highlights ? Float32Array.from({ length: 256 }, (_, i) => 2 ** (STOPS * (shadows * (1 - smooth(0.02, 0.6, i / 255)) + highlights * smooth(0.55, 1, i / 255)))) : undefined;
  const area = local && surroundings(p);

  // From light back to stored values, with the curve and a soft end where more light would burn the picture out.
  const TOP = 6;
  const soft = clamp(Math.max(exposure, shadows * 0.6) * 2);
  const curve = Uint8ClampedArray.from({ length: 4096 * TOP + 1 }, (_, i) => {
    const v = i / 4096;
    const KNEE = 0.62;
    const bent = v > KNEE ? KNEE + (1 - KNEE) * (1 - Math.exp(-(v - KNEE) / (1 - KNEE))) : v;
    return 255 * bend(fromLight(Math.min(1, mix(v, bent, soft))), contrast);
  });
  const d = p.data;
  const colour = 1 + saturation * (saturation > 0 ? 0.6 : 1);
  const top = 4096 * TOP;
  for (let y = 0, i = 0; y < p.height; y++) {
    const base = area?.(y);
    for (let x = 0; x < p.width; x++, i += 4) {
      const k = base ? local![(clamp(base[x]!) * 255) | 0]! * 4096 : 4096;
      let r = curve[Math.min(top, LIGHT[d[i]!]! * gr * k) | 0]!;
      let g = curve[Math.min(top, LIGHT[d[i + 1]!]! * gg * k) | 0]!;
      let b = curve[Math.min(top, LIGHT[d[i + 2]!]! * gb * k) | 0]!;
      if (saturation) {
        const l = luma(r, g, b);
        r = l + (r - l) * colour;
        g = l + (g - l) * colour;
        b = l + (b - l) * colour;
      }
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
  }
}

const bend = (v: number, contrast: number) => {
  if (!contrast) return v;
  if (contrast < 0) return 0.5 + (v - 0.5) * (1 + 0.45 * contrast);
  const s = (x: number) => 1 / (1 + Math.exp(-7 * (x - 0.48)));
  return mix(v, (s(v) - s(0)) / (s(1) - s(0)), contrast * 0.75);
};

/** How bright it is around every point, with the edges kept: what is called a guided filter. */
function surroundings(p: Pixels): (y: number) => Float32Array {
  const small = brightness(shrink(p, 256));
  const { width, height } = small;
  const r = Math.max(2, Math.max(width, height) * 0.06);
  const mean = spread(small, r);
  const square = field(width, height);
  small.data.forEach((v, i) => (square.data[i] = v * v));
  const meanOfSquares = spread(square, r);
  const a = field(width, height);
  const b = field(width, height);
  mean.data.forEach((m, i) => {
    const spreadOut = Math.max(0, meanOfSquares.data[i]! - m * m);
    a.data[i] = spreadOut / (spreadOut + 0.01);
    b.data[i] = m * (1 - a.data[i]!);
  });
  const slope = rowReader(spread(a, r), p.width, p.height);
  const level = rowReader(spread(b, r), p.width, p.height);
  const out = new Float32Array(p.width);
  return (y) => {
    const s = slope(y);
    const l = level(y);
    for (let x = 0, i = y * p.width * 4; x < p.width; x++, i += 4) out[x] = s[x]! * (luma(p.data[i]!, p.data[i + 1]!, p.data[i + 2]!) / 255) + l[x]!;
    return out;
  };
}
