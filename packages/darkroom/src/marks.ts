import type { TextMark } from "@ljuset/domain";

/** The part of a canvas that is needed. The browser's own and the server's both have it. */
export interface Pen {
  font: string;
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  textBaseline: string;
  textAlign: string;
  measureText(text: string): { width: number };
  fillText(text: string, x: number, y: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
}
export interface Faces {
  sans: string;
  serif: string;
}
export const FACES: Faces = { sans: '"Instrument Sans", sans-serif', serif: '"Instrument Serif", serif' };

const GROUND = "#10201c";
const INK = "#e6ecee";
const LINE = "#c79a6b";

function linesOf(pen: Pen, text: string, widest: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && pen.measureText(longer).width > widest) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  if (line) lines.push(line);
  return lines;
}

const SIZE = 0.013;
const WIDEST = 0.34;
/**
 * The label is part of the picture, in its lower right corner, and goes wherever the file goes. The page lays its own
 * label on top, which is easier to read on a phone. Gives back how much of the picture's width and height it takes.
 */
export function drawLabel(pen: Pen, width: number, height: number, text: string, faces: Faces = FACES): [number, number] {
  // A tall picture is seen no wider than it is, so its height does not count.
  const size = Math.max(11, width * (height > width ? SIZE * 1.4 : SIZE));
  pen.font = `400 ${size}px ${faces.sans}`;
  pen.textBaseline = "alphabetic";
  pen.textAlign = "left";
  const lines = linesOf(pen, text, Math.max(width * WIDEST, Math.min(width * 0.9, size * 24)));
  const pad = size * 0.55;
  const w = Math.ceil(Math.max(...lines.map((l) => pen.measureText(l).width)) + pad * 2);
  const h = Math.ceil(lines.length * size * 1.35 + pad * 1.4);
  pen.fillStyle = GROUND;
  pen.fillRect(width - w, height - h, w, h);
  pen.fillStyle = INK;
  lines.forEach((l, i) => pen.fillText(l, width - w + pad, height - h + pad * 0.7 + size * (1.02 + i * 1.35)));
  return [(w / width) * 100, (h / height) * 100];
}

/** Words Adam has placed. Each stands on its own ground, so that it can be read on any picture. */
export function drawTexts(pen: Pen, width: number, height: number, texts: TextMark[], faces: Faces = FACES): void {
  const unit = Math.min(width, height * 1.5);
  for (const t of texts) {
    const [x, y] = [(t.at[0] / 100) * width, (t.at[1] / 100) * height];
    const serif = t.kind === "room";
    const size = unit * (serif ? 0.032 : 0.018);
    let [cx, cy] = [x, y];
    if (t.kind === "measure" && t.to) {
      const [x1, y1] = [(t.to[0] / 100) * width, (t.to[1] / 100) * height];
      const long = Math.hypot(x1 - x, y1 - y) || 1;
      const [nx, ny] = [(-(y1 - y) / long) * size * 0.7, ((x1 - x) / long) * size * 0.7];
      for (const [colour, thick] of [[GROUND, unit * 0.0058], [LINE, unit * 0.0028]] as const) {
        pen.strokeStyle = colour;
        pen.lineWidth = thick;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x1, y1);
        for (const [ex, ey] of [[x, y], [x1, y1]] as const) {
          pen.moveTo(ex - nx, ey - ny);
          pen.lineTo(ex + nx, ey + ny);
        }
        pen.stroke();
      }
      [cx, cy] = [(x + x1) / 2, (y + y1) / 2];
    }
    pen.font = `400 ${size}px ${serif ? faces.serif : faces.sans}`;
    pen.textBaseline = "alphabetic";
    pen.textAlign = "left";
    const lines = linesOf(pen, t.text.trim(), width * 0.6);
    const pad = size * 0.5;
    const w = Math.max(...lines.map((l) => pen.measureText(l).width)) + pad * 2;
    const h = lines.length * size * 1.25 + pad * (serif ? 0.7 : 1);
    // Never outside the picture, wherever it was put.
    const left = Math.min(Math.max(cx - w / 2, 0), Math.max(0, width - w));
    const top = Math.min(Math.max(cy - h / 2, 0), Math.max(0, height - h));
    pen.fillStyle = GROUND;
    pen.fillRect(left, top, w, h);
    pen.fillStyle = INK;
    lines.forEach((l, i) => pen.fillText(l, left + pad, top + pad * (serif ? 0.35 : 0.5) + size * (0.95 + i * 1.25)));
  }
}
