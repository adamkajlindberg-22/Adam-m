import type { Size } from "@ljuset/domain";

export const POSTS = {
  feed: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
  wide: { width: 1200, height: 630 },
  sheet: { width: 2480, height: 3508 },
} as const satisfies Record<string, Size>;
export type PostFormat = keyof typeof POSTS;
/** The picture over everything, or on a sheet in the light or the dark. */
export type PostLook = "full" | "light" | "dark";

export type Page =
  | { kind: "cover" }
  | { kind: "picture"; name?: string }
  | { kind: "facts" };
export interface Post {
  format: PostFormat;
  look: PostLook;
  opening: string;
  address: string;
  place: string;
  /** What stands on the cover, a few short words each. */
  brief: string[];
  /** What stands on the last page. */
  facts: [name: string, value: string][];
  signed: string[];
  /** Beside the code on the sheet: where it leads. */
  see: string;
  code?: boolean[][];
}
export interface Shown extends Size {
  image: CanvasImageSource;
  /** What stands on it, when it is altered. It is written anew, because the crop may take the one in the file. */
  label?: string;
  /** Where the crop lies along the side that is too long, 0 to 100. */
  at: number;
}
type Pen = CanvasRenderingContext2D;

const DARK = "#10201c";
const LIGHT = "#e6ecee";
const LINE = "#c79a6b";
const ACTION = "#9e4430";
/** Instagram lays its own buttons over the top and the bottom of a story. Nothing that has to be read stands there. */
const CLEAR = { top: 250, bottom: 330 };

let family = { serif: "serif", sans: "sans-serif" };
export async function postLetters(): Promise<void> {
  const root = getComputedStyle(document.documentElement);
  family = { serif: root.getPropertyValue("--serif") || "serif", sans: root.getPropertyValue("--sans") || "sans-serif" };
  await Promise.all([`400 100px ${family.serif}`, `400 40px ${family.sans}`, `550 40px ${family.sans}`].map((f) => document.fonts.load(f, "Åäö²"))).catch(() => {});
}
const serif = (size: number) => `400 ${size}px ${family.serif}`;
const sans = (size: number, weight = 400) => `${weight} ${size}px ${family.sans}`;

/** The largest letters that let the words stand on one line, or on two when one would make them small. */
function name(pen: Pen, words: string, width: number, most: number): { size: number; rows: string[] } {
  pen.font = serif(most);
  const long = pen.measureText(words).width;
  if (long <= width) return { size: most, rows: [words] };
  const cut = words.lastIndexOf(" ");
  if (width / long < 0.72 && cut > 0) {
    // "Hägerneholmsvägen 6A": the number stays with the street when the street has a word to give away, otherwise it goes down.
    const middle = [...words.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - words.length / 2) - Math.abs(b - words.length / 2))[0]!;
    const rows = [words.slice(0, middle), words.slice(middle + 1)];
    const wide = Math.max(...rows.map((r) => pen.measureText(r).width));
    return { size: Math.min(most, (most * width) / wide), rows };
  }
  return { size: (most * width) / long, rows: [words] };
}

function picture(pen: Pen, shown: Shown | undefined, x: number, y: number, w: number, h: number) {
  pen.fillStyle = DARK;
  pen.fillRect(x, y, w, h);
  if (!shown) return;
  const scale = Math.max(w / shown.width, h / shown.height);
  const [sw, sh] = [w / scale, h / scale];
  const part = Math.min(100, Math.max(0, shown.at)) / 100;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(shown.image, (shown.width - sw) * part, (shown.height - sh) * part, sw, sh, x, y, w, h);
}
/** The label for an altered picture, in the upper right corner of the picture where no other words stand. */
function label(pen: Pen, words: string | undefined, right: number, top: number, u: number) {
  if (!words) return;
  const size = 25 * u;
  pen.font = sans(size);
  const rows: string[] = [];
  for (const word of words.split(" ")) {
    const next = rows.length ? `${rows.at(-1)} ${word}` : word;
    if (rows.length && pen.measureText(next).width <= 560 * u) rows[rows.length - 1] = next;
    else rows.push(word);
  }
  const wide = Math.max(...rows.map((r) => pen.measureText(r).width)) + 32 * u;
  const tall = rows.length * size * 1.3 + 20 * u;
  pen.fillStyle = LIGHT;
  pen.fillRect(right - wide, top, wide, tall);
  pen.fillStyle = DARK;
  rows.forEach((r, i) => pen.fillText(r, right - wide + 16 * u, top + 10 * u + size * (0.98 + i * 1.3)));
}
const shade = (pen: Pen, w: number, from: number, to: number) => {
  const g = pen.createLinearGradient(0, from, 0, to);
  g.addColorStop(0, "rgb(8 18 16 / 0)");
  g.addColorStop(0.55, "rgb(8 18 16 / 0.62)");
  g.addColorStop(1, "rgb(8 18 16 / 0.86)");
  pen.fillStyle = g;
  pen.fillRect(0, from, w, to - from);
};

/** Words from the foot and up, so that they always stand on the same line however many they are. Gives back where they begin. */
function foot(pen: Pen, post: Post, x: number, base: number, width: number, u: number, ink: string, soft: string, most: number): number {
  let y = base;
  pen.textAlign = "left";
  const [who, ...reach] = post.signed;
  pen.font = sans(27 * u);
  pen.fillStyle = soft;
  pen.fillText([who, reach[0]].filter(Boolean).join(", "), x, y);
  y -= 56 * u;
  if (post.brief.length) {
    pen.fillStyle = LINE;
    pen.fillRect(x, y + 12 * u, width, 2 * u);
    y -= 16 * u;
    let size = 36 * u;
    const gap = "     ";
    pen.font = sans(size, 550);
    const wide = pen.measureText(post.brief.join(gap)).width;
    if (wide > width) pen.font = sans((size *= width / wide), 550);
    pen.fillStyle = ink;
    pen.fillText(post.brief.join(gap), x, y);
    y -= 66 * u;
  }
  if (post.place) {
    pen.font = sans(34 * u);
    pen.fillStyle = soft;
    pen.fillText(post.place, x, y);
    y -= 32 * u;
  }
  const { size, rows } = name(pen, post.address, width, most * u);
  // Clear of what hangs below the line, as in "Hamngatan".
  if (post.place) y -= size * 0.27;
  pen.font = serif(size);
  pen.fillStyle = ink;
  for (const row of rows.reverse()) {
    pen.fillText(row, x - size * 0.03, y);
    y -= size * 0.9;
  }
  y -= 14 * u;
  pen.font = sans(34 * u, 550);
  pen.fillText(post.opening, x, y);
  return y - 34 * u;
}

/** Draws one page. The same function draws it on the screen and into the file, so Adam gets what he sees. */
export function drawPost(pen: Pen, post: Post, page: Page, shown?: Shown): void {
  const { width: W, height: H } = POSTS[post.format];
  const { format, look } = post;
  pen.globalAlpha = 1;
  pen.textBaseline = "alphabetic";
  pen.textAlign = "left";
  if (format === "sheet") return sheet(pen, post, shown, W, H);
  const story = format === "story";
  const wide = format === "wide";
  const u = wide ? 0.72 : 1;
  const side = 76 * u;
  const base = H - (story ? CLEAR.bottom : 76 * u);
  const ground = look === "light" ? LIGHT : DARK;
  const [ink, soft] = look === "light" ? [DARK, "#44564f"] : ["#fff", "#cfd9d6"];

  if (page.kind === "facts") {
    pen.fillStyle = ground;
    pen.fillRect(0, 0, W, H);
    const top = (story ? CLEAR.top : 0) + 150;
    const { size, rows } = name(pen, post.address, W - side * 2, 132);
    pen.font = serif(size);
    pen.fillStyle = ink;
    let y = top + size * 0.6;
    for (const row of rows) pen.fillText(row, side, y), (y += size * 0.92);
    pen.font = sans(34);
    pen.fillStyle = soft;
    pen.fillText(post.place, side, (y += -size * 0.92 + size * 0.27 + 34));
    y += 62;
    const room = base - 150 - y;
    const tall = Math.min(86, room / Math.max(1, post.facts.length));
    for (const [what, value] of post.facts) {
      pen.fillStyle = look === "light" ? "rgb(16 32 28 / 0.22)" : "rgb(230 236 238 / 0.24)";
      pen.fillRect(side, y, W - side * 2, 1.5);
      pen.font = sans(34);
      pen.fillStyle = soft;
      pen.fillText(what, side, y + tall / 2 + 12);
      pen.font = sans(36, 550);
      pen.fillStyle = ink;
      pen.textAlign = "right";
      pen.fillText(value, W - side, y + tall / 2 + 12);
      pen.textAlign = "left";
      y += tall;
    }
    const [who, ...reach] = post.signed;
    pen.fillStyle = LINE;
    pen.fillRect(side, base - 104, W - side * 2, 2);
    pen.font = sans(36, 550);
    pen.fillStyle = ink;
    pen.fillText(who ?? "", side, base - 44);
    pen.font = sans(32);
    pen.fillStyle = soft;
    pen.fillText(reach.join("   "), side, base);
    return;
  }

  if (page.kind === "picture") {
    if (look === "full") {
      picture(pen, shown, 0, 0, W, H);
      if (page.name) {
        shade(pen, W, H * 0.72, H);
        pen.font = serif(84);
        pen.fillStyle = "#fff";
        pen.fillText(page.name, side, base);
      }
    } else {
      pen.fillStyle = ground;
      pen.fillRect(0, 0, W, H);
      const high = base - (page.name ? 120 : 0) - (story ? CLEAR.top : 0);
      picture(pen, shown, 0, story ? CLEAR.top : 0, W, page.name ? high : H);
      if (page.name) {
        pen.font = serif(76);
        pen.fillStyle = ink;
        pen.fillText(page.name, side, base - 14);
      }
    }
    label(pen, shown?.label, W, story ? CLEAR.top : 0, u);
    return;
  }

  if (look === "full") {
    picture(pen, shown, 0, 0, W, H);
    shade(pen, W, H * (wide ? 0.12 : 0.42), H);
    foot(pen, post, side, base, W - side * 2, u, "#fff", "#e6ecee", 168);
    label(pen, shown?.label, W, story ? CLEAR.top : 0, u);
    return;
  }
  pen.fillStyle = ground;
  pen.fillRect(0, 0, W, H);
  if (wide) {
    const at = Math.round(W * 0.53);
    foot(pen, post, at + 48, base, W - at - 48 - 56, u, ink, soft, 132);
    picture(pen, shown, 0, 0, at, H);
    label(pen, shown?.label, at, 0, u);
    return;
  }
  // The words first, so that the picture knows how much room there is.
  const top = foot(pen, post, side, base, W - side * 2, u, ink, soft, 156);
  const from = story ? CLEAR.top - 60 : 0;
  picture(pen, shown, 0, from, W, Math.round(top - 40 - from));
  label(pen, shown?.label, W, from, u);
}

/** A sheet for the window or the hall: seen from the pavement, and a code for the one who stops. */
function sheet(pen: Pen, post: Post, shown: Shown | undefined, W: number, H: number) {
  const u = W / 1080;
  const side = 76 * u;
  const dark = post.look === "dark";
  const [ground, ink, soft] = dark ? [DARK, "#fff", "#cfd9d6"] : [post.look === "light" ? LIGHT : "#fff", DARK, "#44564f"];
  pen.fillStyle = ground;
  pen.fillRect(0, 0, W, H);
  const { size, rows } = name(pen, post.address, W - side * 2, 150 * u);
  const high = Math.round(H * (rows.length > 1 ? 0.41 : 0.495));
  picture(pen, shown, 0, 0, W, high);
  label(pen, shown?.label, W, 0, u);
  let y = high + 78 * u;
  pen.font = sans(36 * u, 550);
  pen.fillStyle = dark ? "#e8a591" : ACTION;
  pen.fillText(post.opening, side, y);
  const code = post.code ? 200 * u : 0;
  pen.font = serif(size);
  pen.fillStyle = ink;
  y += size * 0.86;
  for (const row of rows) pen.fillText(row, side - size * 0.03, y), (y += size * 0.9);
  y += -size * 0.9 + size * 0.27 + 34 * u;
  pen.font = sans(36 * u);
  pen.fillStyle = soft;
  pen.fillText(post.place, side, y);
  // Two columns of facts beside the code.
  y += 40 * u;
  pen.fillStyle = LINE;
  pen.fillRect(side, y, W - side * 2, 2 * u);
  y += 56 * u;
  const width = W - side * 2 - (code ? code + 56 * u : 0);
  const facts = post.facts.slice(0, 6);
  facts.forEach(([what, value], i) => {
    const x = side + (i % 2) * (width / 2);
    const line = y + Math.floor(i / 2) * 84 * u;
    pen.font = sans(22 * u);
    pen.fillStyle = soft;
    pen.fillText(what, x, line);
    pen.font = sans(34 * u, 550);
    pen.fillStyle = ink;
    pen.fillText(value, x, line + 40 * u);
  });
  const base = H - 76 * u;
  const [who, ...reach] = post.signed;
  pen.font = sans(32 * u, 550);
  pen.fillStyle = ink;
  pen.fillText(who ?? "", side, base - 42 * u);
  pen.font = sans(28 * u);
  pen.fillStyle = soft;
  pen.fillText(reach.join("   "), side, base);
  if (!post.code) return;
  const x = W - side - code;
  const top = y - 26 * u;
  pen.fillStyle = "#fff";
  pen.fillRect(x, top, code, code);
  pen.fillStyle = DARK;
  const n = post.code.length;
  const cell = code / n;
  post.code.forEach((row, j) => row.forEach((on, i) => on && pen.fillRect(Math.floor(x + i * cell), Math.floor(top + j * cell), Math.ceil(cell), Math.ceil(cell))));
  pen.font = sans(24 * u);
  pen.fillStyle = soft;
  pen.textAlign = "right";
  pen.fillText(post.see, W - side, top + code + 38 * u);
  pen.textAlign = "left";
}
