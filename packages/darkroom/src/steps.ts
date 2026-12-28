import type { Dusk, Hidden, Made, Paint } from "@ljuset/domain";
import { brightness, clamp, field, insideOf, LIGHT, luma, mix, rowReader, shown, shrink, smooth, spread, toLight, type Field, type Pixels } from "./pixels";

/** Covers what belongs to a person. So little is left under the cover that nothing can be brought back from it. */
export function hide(p: Pixels, covers: Hidden[]): void {
  for (const { box } of covers) {
    const [x0, y0, w, h] = [(box[0] / 100) * p.width, (box[1] / 100) * p.height, (box[2] / 100) * p.width, (box[3] / 100) * p.height];
    const soft = Math.max(1, Math.min(w, h) * 0.08);
    const cells = { x: w >= h ? Math.min(5, Math.round((3 * w) / h)) : 3, y: h > w ? Math.min(5, Math.round((3 * h) / w)) : 3 };
    const from = { x: Math.max(0, Math.floor(x0)), y: Math.max(0, Math.floor(y0)) };
    const to = { x: Math.min(p.width, Math.ceil(x0 + w)), y: Math.min(p.height, Math.ceil(y0 + h)) };
    if (to.x - from.x < 1 || to.y - from.y < 1) continue;
    const means = [field(cells.x, cells.y), field(cells.x, cells.y), field(cells.x, cells.y)];
    const count = field(cells.x, cells.y);
    for (let y = from.y; y < to.y; y++)
      for (let x = from.x; x < to.x; x++) {
        const c = Math.min(cells.y - 1, Math.floor(((y - from.y) / (to.y - from.y)) * cells.y)) * cells.x + Math.min(cells.x - 1, Math.floor(((x - from.x) / (to.x - from.x)) * cells.x));
        const i = (y * p.width + x) * 4;
        means.forEach((m, k) => (m.data[c]! += p.data[i + k]!));
        count.data[c]!++;
      }
    means.forEach((m) => m.data.forEach((v, c) => (m.data[c] = v / Math.max(1, count.data[c]!))));
    const left = Math.max(0, Math.floor(from.x - soft));
    const right = Math.min(p.width, Math.ceil(to.x + soft));
    const upper = Math.max(0, Math.floor(from.y - soft));
    const lower = Math.min(p.height, Math.ceil(to.y + soft));
    const rows = means.map((m) => rowReader(spread(m, 1), right - left, lower - upper));
    for (let y = upper; y < lower; y++) {
      const [r, g, b] = rows.map((read) => read(y - upper)) as [Float32Array, Float32Array, Float32Array];
      for (let x = left; x < right; x++) {
        const outside = Math.hypot(Math.max(from.x - x, x - to.x + 1, 0), Math.max(from.y - y, y - to.y + 1, 0));
        const m = 1 - smooth(0, soft, outside);
        const i = (y * p.width + x) * 4;
        p.data[i] = mix(p.data[i]!, r[x - left]!, m);
        p.data[i + 1] = mix(p.data[i + 1]!, g[x - left]!, m);
        p.data[i + 2] = mix(p.data[i + 2]!, b[x - left]!, m);
      }
    }
  }
}

export const colourOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const middle = (values: number[], share: number) => values.sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * share))] ?? 0;

/** What a surface looks like: how light it is, and how red and how blue for its light, which a shadow does not change. */
type Tone = [light: number, red: number, blue: number];
const toneOf = (r: number, g: number, b: number): Tone => {
  const l = Math.max(6, luma(r, g, b));
  return [l, r / l, b / l];
};
const colourApart = (a: Tone, b: Tone) => Math.hypot(a[1] - b[1], a[2] - b[2]);
const lightApart = (a: Tone, b: Tone) => Math.abs(Math.log2(a[0] / b[0]));

/**
 * Finds the wall in the area that was marked. The marks are made with a finger and take in lamps, sofas and frames. The wall
 * is the surface that there is most of. What edges cut off from it is judged as one piece, by how it looks as a whole, so a
 * curtain in nearly the same colour stays a curtain. Where
 * the eye sees better than this, a tap in `fix` takes one thing away from the wall or adds it.
 */
function wallIn(p: Pixels, { area, fix = [] }: Paint): { mask: Field; near: [Field, Field, Field]; tone: Tone } | undefined {
  const small = shrink(p, 560);
  const { width: w, height: h } = small;
  const size = w * h;
  const inside = insideOf(area, w, h);
  const light = new Float32Array(size), red = new Float32Array(size), blue = new Float32Array(size);
  for (let o = 0; o < size; o++) [light[o], red[o], blue[o]] = toneOf(small.data[o * 4]!, small.data[o * 4 + 1]!, small.data[o * 4 + 2]!);
  const edge = new Uint8Array(size);
  const smoothOnes: number[] = [];
  for (let o = 0; o < size; o++) {
    if (inside.data[o]! < 0.5) continue;
    // Two points away, since an edge in a photo is seldom sharp.
    for (const [n, room] of [[o + 1, 1], [o + w, 1], [o + 2, 1.35], [o + 2 * w, 1.35]] as const)
      if (n < size && (Math.abs(light[n]! - light[o]!) > (9 + light[o]! * 0.05) * room || Math.hypot(red[n]! - red[o]!, blue[n]! - blue[o]!) > 0.1 * room)) edge[o] = 1;
    if (!edge[o]) smoothOnes.push(o);
  }
  if (!smoothOnes.length) return undefined;
  const pieceOf = new Int32Array(size).fill(-1);
  const pieces: number[][] = [];
  for (const start of smoothOnes) {
    if (pieceOf[start]! >= 0) continue;
    const piece = [start];
    pieceOf[start] = pieces.length;
    for (let n = 0; n < piece.length; n++) {
      const o = piece[n]!;
      for (const next of [o % w ? o - 1 : -1, (o + 1) % w ? o + 1 : -1, o - w, o + w]) {
        if (next < 0 || next >= size || pieceOf[next]! >= 0 || edge[next] || inside.data[next]! < 0.5) continue;
        pieceOf[next] = pieces.length;
        piece.push(next);
      }
    }
    pieces.push(piece);
  }
  // The surfaces vote with their size, together with those that look the same. Light falls differently across a wall, so
  // single points say too little.
  const looks = pieces.map((piece) => [light, red, blue].map((f) => middle(piece.map((o) => f[o]!), 0.5)) as Tone);
  const sizes = pieces.map((piece, n) => ({ n, size: piece.length })).sort((x, y) => y.size - x.size);
  const alike = (a: Tone, b: Tone) => Math.exp(-((colourApart(a, b) / 0.07) ** 2) - (lightApart(a, b) / 0.35) ** 2);
  const votes = sizes.slice(0, 12).map(({ n }) => ({ n, votes: sizes.reduce((sum, other) => sum + other.size * alike(looks[n]!, looks[other.n]!), 0) }));
  const tone = looks[votes.sort((x, y) => y.votes - x.votes)[0]!.n]!;
  const isWall = pieces.map((piece, n) => {
    const whole = looks[n]!;
    // A small piece has less to say for itself, and has to be more like the wall.
    const strict = piece.length < size * 0.002 ? 0.6 : 1;
    return colourApart(whole, tone) < 0.12 * strict && lightApart(whole, tone) < 0.7 * strict;
  });
  const mask = field(w, h);
  pieces.forEach((piece, n) => isWall[n] && piece.forEach((o) => (mask.data[o] = 1)));
  // The edges themselves belong to whichever side they look like, so the wall is let out over them again.
  for (let n = 0; n < 3; n++) {
    const from = mask.data.slice();
    for (let o = 0; o < size; o++) if (!from[o] && (pieceOf[o]! < 0 || isWall[pieceOf[o]!]) && inside.data[o]! >= 0.5 && ((o % w && from[o - 1]) || ((o + 1) % w && from[o + 1]) || from[o - w] || from[o + w])) mask.data[o] = 1;
  }
  for (const [x, y] of fix) {
    const seed = Math.min(h - 1, Math.floor((y / 100) * h)) * w + Math.min(w - 1, Math.floor((x / 100) * w));
    if (inside.data[seed]! < 0.5) continue;
    const at = [light[seed]!, red[seed]!, blue[seed]!] as Tone;
    const to = mask.data[seed]! > 0.5 ? 0 : 1;
    const seen = new Uint8Array(size);
    const thing = [seed];
    seen[seed] = 1;
    for (let n = 0; n < thing.length; n++) {
      const o = thing[n]!;
      for (const next of [o % w ? o - 1 : -1, (o + 1) % w ? o + 1 : -1, o - w, o + w]) {
        if (next < 0 || next >= size || seen[next] || inside.data[next]! < 0.5) continue;
        const t = [light[next]!, red[next]!, blue[next]!] as Tone;
        if (lightApart(t, at) > 0.4 || colourApart(t, at) > 0.1 || Math.abs(t[0] - light[o]!) > 7 + t[0] * 0.03) continue;
        seen[next] = 1;
        thing.push(next);
      }
    }
    for (const o of thing) mask.data[o] = to;
    // The rim of a thing is a mix of it and what is behind, and goes with it.
    for (const o of thing) for (const next of [o - 1, o + 1, o - w, o + w, o - 2, o + 2, o - 2 * w, o + 2 * w]) if (next >= 0 && next < size && !seen[next] && inside.data[next]! >= 0.5) mask.data[next] = to;
  }
  // What the wall looks like close by. Light falls differently across a wall, and a shadow is not another thing.
  const reach = Math.round(w / 22);
  const weight = spread(mask, reach);
  const near = [light, red, blue].map((f, k) => {
    const sum = spread({ width: w, height: h, data: f.map((v, o) => v * mask.data[o]!) }, reach);
    for (let o = 0; o < size; o++) sum.data[o] = weight.data[o]! > 0.004 ? sum.data[o]! / weight.data[o]! : tone[k]!;
    return sum;
  }) as [Field, Field, Field];
  return { mask, near, tone };
}

/**
 * Another colour on a wall. Every point keeps how much lighter or darker, and how much warmer or cooler, it is than the wall
 * as a whole. Shadows, sunlight, cracks and stains are therefore still there. What is not wall in the marked area is left alone.
 */
export function paint(p: Pixels, walls: Paint[]): void {
  for (const wall of walls) {
    const found = wallIn(p, wall);
    if (!found) continue;
    const { tone, mask, near } = found;
    const inside = insideOf(wall.area, p.width, p.height);
    const rows = [mask, ...near].map((f) => rowReader(f, p.width, p.height));
    // The colour is as bright as chosen where the wall is as bright as it mostly is.
    const usual = [tone[0] * tone[1], 0, tone[0] * tone[2]];
    usual[1] = (tone[0] - 0.2126 * usual[0]! - 0.0722 * usual[2]!) / 0.7152;
    const lit = usual.map((v) => Math.max(0.01, toLight(v / 255)));
    const target = colourOf(wall.colour).map((v) => toLight(v / 255));
    const kept = field(p.width, p.height);
    for (let y = 0, o = 0; y < p.height; y++) {
      const [m, l, r, b] = rows.map((read) => read(y)) as [Float32Array, Float32Array, Float32Array, Float32Array];
      for (let x = 0; x < p.width; x++, o++) {
        const here = inside.data[o]! * m[x]!;
        if (here < 0.01) continue;
        const t = toneOf(p.data[o * 4]!, p.data[o * 4 + 1]!, p.data[o * 4 + 2]!);
        const close: Tone = [l[x]!, r[x]!, b[x]!];
        kept.data[o] = here * (1 - smooth(0.13, 0.28, colourApart(t, close))) * (1 - smooth(0.7, 1.3, lightApart(t, close)));
      }
    }
    const soft = spread(kept, Math.max(1, Math.round(p.width / 1400)));
    for (let i = 0, o = 0; o < soft.data.length; i += 4, o++) {
      const m = soft.data[o]!;
      if (m < 0.004) continue;
      for (let k = 0; k < 3; k++) {
        // Glare grows slowly towards white, so a light colour does not burn out where the old paint was glossy.
        const room = Math.max(0.05, 1 / target[k]! - 1);
        const over = LIGHT[p.data[i + k]!]! / lit[k]!;
        p.data[i + k] = mix(p.data[i + k]!, shown(target[k]! * (over > 1 ? 1 + room * (1 - Math.exp(-(over - 1) / (room * 1.6))) : over)), m);
      }
    }
  }
}

/** Where the sky is, and what it looks like around every point. */
interface Sky {
  mask: Field;
  colour: [Field, Field, Field];
  /** How far down it goes, in parts of the height. */
  horizon: number;
}
/** The sky is what is bright and hangs together with the upper edge. Blue is not asked for: Swedish skies are often white. */
export function skyOf(p: Pixels): Sky | undefined {
  const small = shrink(p, 320);
  const { width: w, height: h, data: d } = small;
  const sky = field(w, h);
  const bright = brightness(small);
  const skyLike = (o: number) => bright.data[o]! > 0.42 && d[o * 4 + 2]! >= d[o * 4]! - 12;
  const queue: number[] = [];
  for (let x = 0; x < w; x++) if (skyLike(x)) (sky.data[x] = 1), queue.push(x);
  while (queue.length) {
    const o = queue.pop()!;
    const x = o % w;
    for (const n of [x > 0 ? o - 1 : -1, x < w - 1 ? o + 1 : -1, o - w, o + w]) {
      if (n < 0 || n >= sky.data.length || sky.data[n] || !skyLike(n)) continue;
      const apart = Math.abs(d[n * 4]! - d[o * 4]!) + Math.abs(d[n * 4 + 1]! - d[o * 4 + 1]!) + Math.abs(d[n * 4 + 2]! - d[o * 4 + 2]!);
      if (apart < 26) (sky.data[n] = 1), queue.push(n);
    }
  }
  // Clouds have edges of their own. What lies mostly in the sky and is as bright as it is sky as well.
  for (let round = 0; round < 3; round++) {
    const near = spread(sky, 4);
    sky.data.forEach((v, o) => !v && near.data[o]! > 0.5 && bright.data[o]! > 0.5 && (sky.data[o] = 1));
  }
  const size = sky.data.reduce((sum, v) => sum + v, 0);
  if (size < w * h * 0.01) return undefined;
  const last = sky.data.lastIndexOf(1);
  const around = spread(sky, 6);
  const colour = [0, 1, 2].map((k) => {
    const f = field(w, h);
    sky.data.forEach((v, o) => v && (f.data[o] = d[o * 4 + k]!));
    const sum = spread(f, 6);
    sum.data.forEach((v, o) => (sum.data[o] = around.data[o]! > 0 ? v / around.data[o]! : 0));
    return sum;
  }) as Sky["colour"];
  // A little wider than what was found: how alike a point is to the sky beside it decides at the edge.
  const wide = spread(sky, 2);
  wide.data.forEach((v, o) => (wide.data[o] = v > 0 ? 1 : 0));
  return { mask: spread(wide, 1), colour, horizon: Math.floor(last / w) / h };
}

const HEAVEN: [number, [number, number, number]][] = [
  [0, [22, 34, 62]],
  [0.55, [70, 82, 122]],
  [0.82, [186, 132, 124]],
  [1, [226, 158, 112]],
];
const heavenAt = (t: number): [number, number, number] => {
  const i = Math.max(1, HEAVEN.findIndex(([at]) => at >= t));
  const [a, from] = HEAVEN[i - 1]!;
  const [b, to] = HEAVEN[i]!;
  const k = clamp((t - a) / (b - a));
  return [0, 1, 2].map((c) => mix(from[c]!, to[c]!, k)) as [number, number, number];
};

/** Day turned into evening. Nothing is moved, added or taken away: only the light is another. */
export function dusk(p: Pixels, { where, strength, windows }: Dusk): void {
  const s = clamp(strength / 100);
  const outside = where === "outside";
  const glass = field(p.width, p.height);
  for (const area of windows) insideOf(area, p.width, p.height).data.forEach((v, o) => v && (glass.data[o] = Math.max(glass.data[o]!, v)));
  const found = outside ? skyOf(p) : undefined;
  const horizon = found?.horizon ?? 0;
  const sky = found && rowReader(found.mask, p.width, p.height);
  const skyColour = found?.colour.map((f) => rowReader(f, p.width, p.height));
  // The light from a window spreads around it.
  const shine = spread(spread(brightnessOf(glass, 256), 7), 7);
  const glow = rowReader(shine, p.width, p.height);
  const [dim, warm] = outside ? [mix(1, 0.2, s), [0.74, 0.88, 1.3]] : [mix(1, 0.62, s), [1.12, 0.98, 0.78]];
  const tone = warm.map((c) => mix(1, c, s));
  const d = p.data;
  for (let y = 0, i = 0; y < p.height; y++) {
    const above = sky?.(y);
    const beside = skyColour?.map((read) => read(y));
    const around = glow(y);
    const heaven = heavenAt(horizon ? Math.min(1, y / p.height / horizon) : 0);
    for (let x = 0; x < p.width; x++, i += 4) {
      const [r, g, b] = [d[i]!, d[i + 1]!, d[i + 2]!];
      const l = luma(r, g, b) / 255;
      const inGlass = glass.data[y * p.width + x]!;
      // Leaves against the sky are dark, and stay leaves.
      const apart = above && above[x]! > 0 ? Math.abs(r - beside![0]![x]!) + Math.abs(g - beside![1]![x]!) + Math.abs(b - beside![2]![x]!) : 0;
      // Lighter than the sky beside it is cloud. Darker is a roof, a branch or a lamp post.
      const lighter = above && above[x]! > 0 && l > luma(beside![0]![x]!, beside![1]![x]!, beside![2]![x]!) / 255 && b >= r - 14;
      const m = above ? above[x]! * smooth(0.3, 0.5, l) * (lighter ? 1 : 1 - smooth(70, 170, apart)) * (1 - inGlass) * s : 0;
      const halo = around[x]! * (1 - inGlass) * s * (outside ? 0.5 : 0);
      const v = [r, g, b];
      for (let k = 0; k < 3; k++) {
        let out = LIGHT[v[k]!]! * dim * tone[k]!;
        if (inGlass) {
          const lit = outside ? [1, 0.66, 0.32][k]! * mix(0.35, 0.95, l) : LIGHT[v[k]!]! * [0.07, 0.11, 0.24][k]!;
          out = mix(out, lit, inGlass * s);
        }
        out += halo * [0.5, 0.3, 0.12][k]! * (0.25 + l);
        const seen = shown(out);
        d[i + k] = m ? mix(seen, heaven[k]! + (l - 0.75) * 60, m) : seen;
      }
    }
  }
}
function brightnessOf(f: Field, longest: number): Field {
  const scale = Math.min(1, longest / Math.max(f.width, f.height));
  const out = field(Math.max(1, Math.round(f.width * scale)), Math.max(1, Math.round(f.height * scale)));
  const count = field(out.width, out.height);
  for (let y = 0; y < f.height; y++)
    for (let x = 0; x < f.width; x++) {
      const o = Math.min(out.height - 1, Math.floor(y * scale)) * out.width + Math.min(out.width - 1, Math.floor(x * scale));
      out.data[o]! += f.data[y * f.width + x]!;
      count.data[o]!++;
    }
  out.data.forEach((v, o) => (out.data[o] = v / Math.max(1, count.data[o]!)));
  return out;
}

/** Everything outside the marked area is the original, point by point, whatever the model has done there. */
export function layMade(p: Pixels, made: Pixels, area: Made["area"]): void {
  const [x0, y0, x1, y1] = [(area[0] / 100) * p.width, (area[1] / 100) * p.height, ((area[0] + area[2]) / 100) * p.width, ((area[1] + area[3]) / 100) * p.height];
  const soft = Math.max(1, Math.min(x1 - x0, y1 - y0) * 0.04);
  const channels = [0, 1, 2].map((k) => {
    const f = field(made.width, made.height);
    f.data.forEach((_, o) => (f.data[o] = made.data[o * 4 + k]!));
    return rowReader(f, p.width, p.height);
  });
  // The edge of the area is soft, except where it is also the edge of the picture.
  const edge = (at: number, from: number, to: number, end: number) => Math.min(from <= 0.5 ? 1 : smooth(0, soft, at - from), to >= end - 0.5 ? 1 : smooth(0, soft, to - at));
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(p.height, Math.ceil(y1)); y++) {
    const rows = channels.map((read) => read(y));
    const my = edge(y + 0.5, y0, y1, p.height);
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(p.width, Math.ceil(x1)); x++) {
      const m = my * edge(x + 0.5, x0, x1, p.width);
      const i = (y * p.width + x) * 4;
      for (let k = 0; k < 3; k++) p.data[i + k] = mix(p.data[i + k]!, rows[k]![x]!, m);
    }
  }
}

/**
 * How far the model has moved the room, from 0 to 1. Outside the marked area its picture has to be the original still: if
 * walls and windows are not where they were, it has drawn another room, and then the furniture does not fit this one.
 */
export function drift(original: Pixels, made: Pixels, area: Made["area"]): number {
  const [a, b] = [shrink(original, 256), shrink(made, 256)];
  const channel = (p: Pixels, k: number) => {
    const f = field(p.width, p.height);
    f.data.forEach((_, o) => (f.data[o] = p.data[o * 4 + k]!));
    return spread(f, 1);
  };
  const other = [0, 1, 2].map((k) => rowReader(channel(b, k), a.width, a.height));
  const own = [0, 1, 2].map((k) => channel(a, k));
  let sum = 0;
  let n = 0;
  for (let y = 0; y < a.height; y++) {
    const rows = other.map((read) => read(y));
    const py = ((y + 0.5) / a.height) * 100;
    for (let x = 0; x < a.width; x++) {
      const px = ((x + 0.5) / a.width) * 100;
      if (px > area[0] && px < area[0] + area[2] && py > area[1] && py < area[1] + area[3]) continue;
      sum += Math.min(1, own.reduce((d, f, k) => d + Math.abs(f.data[y * a.width + x]! - rows[k]![x]!), 0) / 200);
      n++;
    }
  }
  return n ? sum / n : 0;
}
export const MOST_DRIFT = 0.12;
