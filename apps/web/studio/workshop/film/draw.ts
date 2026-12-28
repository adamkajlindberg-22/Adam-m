import { camera, CLOSING, FADE, type Cue, type Move, type Size, type Timeline } from "@ljuset/domain";

export interface Scene {
  id: string;
  move: Move;
  /** What stands on it, when it is altered. */
  label?: string;
  room?: string;
}
/** A film as it is to be drawn. The same function draws it on the screen and into the file, so Adam gets what he sees. */
export interface Reel {
  frame: Size;
  scenes: Scene[];
  line: Timeline;
  address: string;
  place: string;
  /** Who to call, on the last page. */
  closing: string[];
  /** The names of the address and the rooms stand in the picture. */
  names: boolean;
  /** Set when the captions are part of the picture. */
  cues?: Cue[];
}
/** The picture of a scene at a certain time, with its own size. */
export interface Seen extends Size {
  image: CanvasImageSource;
}
type Pen = CanvasRenderingContext2D;

const DARK = "#0a1614";
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const soft = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));
let family: { serif: string; sans: string } | undefined;
/** The portal's own letters. They must have arrived before the first picture of the film is drawn. */
export async function filmLetters(): Promise<void> {
  const root = getComputedStyle(document.documentElement);
  family = { serif: root.getPropertyValue("--serif") || "serif", sans: root.getPropertyValue("--sans") || "sans-serif" };
  await Promise.all([document.fonts.load(`400 100px ${family.serif}`, "Åäö"), document.fonts.load(`550 40px ${family.sans}`, "Åäö"), document.fonts.load(`400 40px ${family.sans}`, "Åäö")]).catch(() => {});
}
const serif = (size: number) => `400 ${size}px ${family?.serif ?? "serif"}`;
const sans = (size: number, weight = 400) => `${weight} ${size}px ${family?.sans ?? "sans-serif"}`;

export const sceneAt = (line: Timeline, t: number) => Math.max(0, line.scenes.findLastIndex((s) => s.from <= t));

function wrap(pen: Pen, words: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of words.split(/ +/)) {
    const next = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && pen.measureText(next).width <= width) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}

/** The same number of lines, but as even as they can be, so that no word is left alone on the last one. */
function even(pen: Pen, words: string, width: number): string[] {
  const { length } = wrap(pen, words, width);
  if (length < 2) return wrap(pen, words, width);
  let [low, high] = [width / length, width];
  while (high - low > 8) {
    const mid = (low + high) / 2;
    if (wrap(pen, words, mid).length > length) low = mid;
    else high = mid;
  }
  return wrap(pen, words, high);
}

/** Draws the film as it is after `t` seconds. A scene that has not been fetched leaves the dark behind it. */
export function draw(pen: Pen, reel: Reel, t: number, seen: (i: number) => Seen | undefined): void {
  const { frame, scenes, line } = reel;
  const { width: W, height: H } = frame;
  const upright = H > W;
  const side = upright ? 84 : 110;
  pen.globalAlpha = 1;
  pen.fillStyle = DARK;
  pen.fillRect(0, 0, W, H);
  pen.textBaseline = "alphabetic";
  pen.textAlign = "left";
  const at = sceneAt(line, t);
  const since = t - (line.scenes[at]?.from ?? 0);
  const both = at > 0 && since < FADE;
  for (const i of both ? [at - 1, at] : [at]) {
    const scene = scenes[i];
    const shown = scene && seen(i);
    if (!shown) continue;
    const { from, to } = line.scenes[i]!;
    const [a, b] = camera(scene.move, shown, frame);
    const p = clamp((t - from) / (to - from + FADE));
    const mid = (x: number, y: number) => x + (y - x) * p;
    const width = mid(a.width, b.width);
    pen.globalAlpha = i === at && at > 0 ? soft(since / FADE) : 1;
    pen.drawImage(shown.image, 0, 0, shown.width, shown.height, mid(a.x, b.x), mid(a.y, b.y), width, (width * shown.height) / shown.width);
  }
  pen.globalAlpha = 1;

  const cue = reel.cues?.find((c) => t >= c.from && t < c.to);
  const base = H - (upright ? 230 : 84);
  if (reel.names || reel.cues) {
    const shade = pen.createLinearGradient(0, H * 0.55, 0, H);
    shade.addColorStop(0, "rgb(8 18 16 / 0)");
    shade.addColorStop(1, "rgb(8 18 16 / 0.72)");
    pen.fillStyle = shade;
    pen.fillRect(0, H * 0.55, W, H * 0.45);
  }
  if (reel.names && t < line.closing) {
    const title = at === 0;
    const words = title ? reel.address : scenes[at]?.room;
    if (words) {
      // A name stays while the film is in the same room.
      let first = at;
      while (first > 1 && scenes[first - 1]!.room === words) first--;
      let last = at;
      while (!title && scenes[last + 1]?.room === words) last++;
      const come = soft((t - line.scenes[first]!.from - 0.25) / 0.6);
      const go = soft((line.scenes[last]!.to - t) / 0.4);
      let size = upright ? 138 : 148;
      pen.font = serif(size);
      const wide = pen.measureText(words).width;
      if (wide > W - side * 2) pen.font = serif((size *= (W - side * 2) / wide));
      // Room for the captions beneath, so that nothing jumps when they come and go.
      const foot = base - (reel.cues ? (upright ? 170 : 150) : 0) - (title && reel.place ? (upright ? 76 : 70) : 0);
      pen.globalAlpha = Math.min(come, at === scenes.length - 1 ? 1 : go);
      pen.fillStyle = "#fff";
      pen.fillText(words, side, foot + (1 - come) * 24);
      if (title && reel.place) {
        pen.font = sans(upright ? 42 : 40);
        pen.fillText(reel.place, side, foot + (upright ? 76 : 70));
      }
      pen.globalAlpha = 1;
    }
  }

  // The last page comes over the last picture. The labels and what is said lie on top of it.
  if (t >= line.closing && reel.closing.length) {
    const come = soft((t - line.closing) / 0.7);
    pen.globalAlpha = come;
    pen.fillStyle = "rgb(10 22 20 / 0.94)";
    pen.fillRect(0, 0, W, H);
    pen.fillStyle = "#fff";
    let size = upright ? 150 : 156;
    pen.font = serif(size);
    const wide = pen.measureText(reel.address).width;
    if (wide > W - side * 2) pen.font = serif((size *= (W - side * 2) / wide));
    const middle = H * 0.46;
    pen.fillText(reel.address, side, middle);
    pen.fillStyle = "#c79a6b";
    pen.fillRect(side, middle + 56, (W - side * 2) * soft((t - line.closing) / CLOSING + 0.2), 2);
    pen.fillStyle = "#fff";
    reel.closing.forEach((words, i) => {
      pen.font = sans(upright ? 46 : 42, i ? 400 : 550);
      pen.fillText(words, side, middle + 140 + i * (upright ? 68 : 62));
    });
    pen.globalAlpha = 1;
  }

  // Never faded: the label is there for as long as anything of the picture is.
  const labels = t >= line.closing + 0.7 ? [] : [...new Set((both ? [at - 1, at] : [at]).flatMap((i) => scenes[i]?.label ?? []))];
  let y = upright ? 150 : 56;
  for (const words of labels) {
    const size = upright ? 38 : 34;
    pen.font = sans(size);
    const rows = even(pen, words, W - side * 2 - 48);
    const box = Math.max(...rows.map((r) => pen.measureText(r).width)) + 48;
    const tall = rows.length * size * 1.3 + 30;
    pen.fillStyle = "#e6ecee";
    pen.fillRect(side, y, box, tall);
    pen.fillStyle = "#10201c";
    rows.forEach((r, i) => pen.fillText(r, side + 24, y + 15 + size * (1.02 + i * 1.3)));
    y += tall + 12;
  }

  if (cue) {
    const size = upright ? 48 : 44;
    pen.font = sans(size, 550);
    const rows = even(pen, cue.text, Math.min(W - side * 2 - 48, 1300));
    const tall = rows.length * size * 1.32 + 36;
    const box = Math.max(...rows.map((r) => pen.measureText(r).width)) + 48;
    const top = base + (upright ? 40 : 34) - tall;
    pen.fillStyle = "rgb(10 22 20 / 0.86)";
    pen.fillRect(side, top, box, tall);
    pen.fillStyle = "#fff";
    rows.forEach((r, i) => pen.fillText(r, side + 24, top + 18 + size * (1.02 + i * 1.32)));
  }
}
