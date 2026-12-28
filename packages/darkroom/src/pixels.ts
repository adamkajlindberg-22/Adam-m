/** Red, green, blue and alpha, row by row, as a canvas gives them. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}
export const blank = (width: number, height: number): Pixels => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
export const copy = (p: Pixels): Pixels => ({ width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) });

export const clamp = (v: number, min = 0, max = 1) => (v < min ? min : v > max ? max : v);
export const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Stored values are not light. Sums and products are only right on light. */
export const toLight = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const fromLight = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const LIGHT = Float32Array.from({ length: 256 }, (_, i) => toLight(i / 255));
/** The way back, as the value a file stores. Fine enough that no step shows, and much quicker than working it out. */
const SHOWN = Uint8ClampedArray.from({ length: 16385 }, (_, i) => 255 * fromLight(i / 16384));
export const shown = (light: number) => SHOWN[light <= 0 ? 0 : light >= 1 ? 16384 : (light * 16384 + 0.5) | 0]!;
export const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** One value per point: a mask, or the brightness of a small copy. */
export interface Field {
  width: number;
  height: number;
  data: Float32Array;
}
export const field = (width: number, height: number): Field => ({ width, height, data: new Float32Array(width * height) });

/** A smaller copy, every point the mean of what it covers. Never larger than the picture itself. */
export function shrink(p: Pixels, longest: number): Pixels {
  const scale = Math.min(1, longest / Math.max(p.width, p.height));
  if (scale === 1) return p;
  const out = blank(Math.max(1, Math.round(p.width * scale)), Math.max(1, Math.round(p.height * scale)));
  for (let y = 0; y < out.height; y++) {
    const y0 = Math.floor((y * p.height) / out.height);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * p.height) / out.height));
    for (let x = 0; x < out.width; x++) {
      const x0 = Math.floor((x * p.width) / out.width);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * p.width) / out.width));
      let r = 0, g = 0, b = 0;
      for (let sy = y0; sy < y1; sy++)
        for (let i = (sy * p.width + x0) * 4, end = (sy * p.width + x1) * 4; i < end; i += 4) {
          r += p.data[i]!;
          g += p.data[i + 1]!;
          b += p.data[i + 2]!;
        }
      const n = (y1 - y0) * (x1 - x0);
      const o = (y * out.width + x) * 4;
      out.data[o] = r / n;
      out.data[o + 1] = g / n;
      out.data[o + 2] = b / n;
      out.data[o + 3] = 255;
    }
  }
  return out;
}

/** The mean over a square around every point. The time it takes does not depend on the size of the square. */
export function spread(f: Field, radius: number): Field {
  const r = Math.max(0, Math.round(radius));
  if (!r) return f;
  const pass = (src: Float32Array, dst: Float32Array, lines: number, length: number, step: number, next: number) => {
    for (let l = 0; l < lines; l++) {
      const start = l * next;
      let sum = 0;
      let n = 0;
      for (let i = 0; i < Math.min(r, length); i++, n++) sum += src[start + i * step]!;
      for (let i = 0; i < length; i++) {
        if (i + r < length) (sum += src[start + (i + r) * step]!), n++;
        if (i - r - 1 >= 0) (sum -= src[start + (i - r - 1) * step]!), n--;
        dst[start + i * step] = sum / n;
      }
    }
  };
  const across = field(f.width, f.height);
  const out = field(f.width, f.height);
  pass(f.data, across.data, f.height, f.width, 1, f.width);
  pass(across.data, out.data, f.width, f.height, f.width, 1);
  return out;
}

/** Reads a small field at the places of a larger picture, one row at a time, with soft steps between its points. */
export function rowReader(f: Field, width: number, height: number) {
  const row = new Float32Array(width);
  const sx = f.width / width;
  const sy = f.height / height;
  return (y: number): Float32Array => {
    const fy = clamp((y + 0.5) * sy - 0.5, 0, f.height - 1);
    const y0 = Math.floor(fy);
    const a = y0 * f.width;
    const b = Math.min(f.height - 1, y0 + 1) * f.width;
    const ty = fy - y0;
    for (let x = 0; x < width; x++) {
      const fx = clamp((x + 0.5) * sx - 0.5, 0, f.width - 1);
      const x0 = fx | 0;
      const x1 = x0 + 1 < f.width ? x0 + 1 : x0;
      const tx = fx - x0;
      const top = f.data[a + x0]! * (1 - tx) + f.data[a + x1]! * tx;
      const low = f.data[b + x0]! * (1 - tx) + f.data[b + x1]! * tx;
      row[x] = top * (1 - ty) + low * ty;
    }
    return row;
  };
}
export const brightness = (p: Pixels): Field => {
  const f = field(p.width, p.height);
  for (let i = 0, o = 0; o < f.data.length; i += 4, o++) f.data[o] = luma(p.data[i]!, p.data[i + 1]!, p.data[i + 2]!) / 255;
  return f;
};

/** The points inside a closed line, whose corners are given in percent. The edge is soft over a point or two. */
export function insideOf(area: readonly (readonly [number, number])[], width: number, height: number): Field {
  const f = field(width, height);
  const FINE = 4;
  const corners = area.map(([x, y]) => [(x / 100) * width, (y / 100) * height] as const);
  if (corners.length < 3) return f;
  for (let y = 0; y < height; y++)
    for (let s = 0; s < FINE; s++) {
      const at = y + (s + 0.5) / FINE;
      const crossings: number[] = [];
      corners.forEach(([x0, y0], i) => {
        const [x1, y1] = corners[(i + 1) % corners.length]!;
        if (y0 <= at !== y1 <= at) crossings.push(x0 + ((at - y0) / (y1 - y0)) * (x1 - x0));
      });
      crossings.sort((a, b) => a - b);
      for (let c = 0; c + 1 < crossings.length; c += 2) {
        const from = clamp(crossings[c]!, 0, width);
        const to = clamp(crossings[c + 1]!, 0, width);
        for (let x = Math.floor(from); x < Math.ceil(to); x++) f.data[y * width + x]! += (Math.min(to, x + 1) - Math.max(from, x)) / FINE;
      }
    }
  return f;
}
