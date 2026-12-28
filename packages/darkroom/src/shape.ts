import type { Spot, Shape } from "@ljuset/domain";
import { blank, type Pixels } from "./pixels";

/** Where a point of the finished picture comes from in the original, both in percent, and the size it ends up in. */
export interface Lens {
  width: number;
  height: number;
  toOriginal(at: Spot): Spot;
  toFinished(at: Spot): Spot;
}
const RAD = Math.PI / 180;

/** Straightening leaves empty corners. The picture is moved just close enough to have none, so nothing is ever made up. */
export function lensOf(shape: Shape | undefined, width: number, height: number): Lens {
  const { turn = 0, tilt = 0, vertical = 0, horizontal = 0, lens = 0, crop = [0, 0, 100, 100] } = shape ?? {};
  const lying = turn === 90 || turn === 270;
  const W = lying ? height : width;
  const H = lying ? width : height;
  const a = W / H;
  const cos = Math.cos(tilt * RAD);
  const sin = Math.sin(tilt * RAD);
  const kv = (vertical / 100) * 0.45;
  const kh = ((horizontal / 100) * 0.45) / a;
  const kl = (lens / 100) * 0.25;
  const reach = a * a + 1;

  const straight = (u: number, v: number, zoom: number): Spot => {
    const X = ((u - 0.5) * 2 * a) / zoom;
    const Y = ((v - 0.5) * 2) / zoom;
    const w = 1 + kv * Y + kh * X;
    const x0 = X / w;
    const y0 = Y / w;
    const x = x0 * cos + y0 * sin;
    const y = y0 * cos - x0 * sin;
    const f = 1 + (kl * (x * x + y * y)) / reach;
    return [(x * f) / (2 * a) + 0.5, (y * f) / 2 + 0.5];
  };
  const full = (zoom: number) => {
    for (let i = 0; i <= 8; i++)
      for (const [u, v] of [[i / 8, 0], [i / 8, 1], [0, i / 8], [1, i / 8]] as Spot[]) {
        const [x, y] = straight(u, v, zoom);
        if (x < -1e-6 || y < -1e-6 || x > 1 + 1e-6 || y > 1 + 1e-6) return false;
      }
    return true;
  };
  let zoom = 1;
  if (!full(1)) {
    let out = 1;
    zoom = 4;
    for (let n = 0; n < 24; n++) {
      const half = (out + zoom) / 2;
      if (full(half)) zoom = half;
      else out = half;
    }
  }
  const [cx, cy, cw, ch] = crop;
  const toOriginal = ([px, py]: Spot): Spot => {
    const [u, v] = straight((cx + (px * cw) / 100) / 100, (cy + (py * ch) / 100) / 100, zoom);
    const [x, y] = turn === 90 ? [v, 1 - u] : turn === 180 ? [1 - u, 1 - v] : turn === 270 ? [1 - v, u] : [u, v];
    return [x * 100, y * 100];
  };
  /** The other way has no formula, so it is found step by step: a handful is enough. */
  const toFinished = (wanted: Spot): Spot => {
    let at: Spot = [50, 50];
    for (let n = 0; n < 12; n++) {
      const [x, y] = toOriginal(at);
      const [xu, yu] = toOriginal([at[0] + 0.1, at[1]]);
      const [xv, yv] = toOriginal([at[0], at[1] + 0.1]);
      const [a1, b1, c1, d1] = [(xu - x) * 10, (xv - x) * 10, (yu - y) * 10, (yv - y) * 10];
      const det = a1 * d1 - b1 * c1;
      if (Math.abs(det) < 1e-9) break;
      const dx = wanted[0] - x;
      const dy = wanted[1] - y;
      at = [at[0] + (d1 * dx - b1 * dy) / det, at[1] + (a1 * dy - c1 * dx) / det];
      if (Math.abs(dx) + Math.abs(dy) < 1e-4) break;
    }
    return at;
  };
  return { width: Math.max(1, Math.round((W * cw) / 100)), height: Math.max(1, Math.round((H * ch) / 100)), toOriginal, toFinished };
}

export function reshape(p: Pixels, shape: Shape | undefined): Pixels {
  if (!shape) return p;
  const lens = lensOf(shape, p.width, p.height);
  const out = blank(lens.width, lens.height);
  const { data: s, width: w, height: h } = p;
  const d = out.data;
  for (let y = 0, o = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++, o += 4) {
      const at = lens.toOriginal([((x + 0.5) / out.width) * 100, ((y + 0.5) / out.height) * 100]);
      const fx = Math.min(w - 1, Math.max(0, (at[0] / 100) * w - 0.5));
      const fy = Math.min(h - 1, Math.max(0, (at[1] / 100) * h - 0.5));
      const x0 = fx | 0;
      const y0 = fy | 0;
      const tx = fx - x0;
      const ty = fy - y0;
      const i = (y0 * w + x0) * 4;
      const r = x0 + 1 < w ? 4 : 0;
      const l = y0 + 1 < h ? w * 4 : 0;
      const [a, b, c, e] = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
      d[o] = s[i]! * a + s[i + r]! * b + s[i + l]! * c + s[i + l + r]! * e;
      d[o + 1] = s[i + 1]! * a + s[i + r + 1]! * b + s[i + l + 1]! * c + s[i + l + r + 1]! * e;
      d[o + 2] = s[i + 2]! * a + s[i + r + 2]! * b + s[i + l + 2]! * c + s[i + l + r + 2]! * e;
      d[o + 3] = 255;
    }
  return out;
}
