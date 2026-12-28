import type { ModelResult } from "@ljuset/domain";
import { drawTexts, FACES, type Faces, type Pen } from "./marks";

interface LongPen extends Pen {
  save(): void;
  restore(): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  rect(x: number, y: number, w: number, h: number): void;
  clip(): void;
}
/**
 * Stands in for a picture model until there is a key to one. It draws where the furniture or the change would be, in lines
 * that nobody can take for a real picture, so that the whole way through the Studio can be tried.
 */
export function standIn(pen: LongPen, width: number, height: number, made: ModelResult["made"], says: { title: string }, faces: Faces = FACES): void {
  const [x, y, w, h] = [(made.area[0] / 100) * width, (made.area[1] / 100) * height, (made.area[2] / 100) * width, (made.area[3] / 100) * height];
  const thick = Math.max(2, width * 0.0025);
  pen.save();
  pen.beginPath();
  pen.rect(x, y, w, h);
  pen.clip();
  pen.lineWidth = thick * 0.6;
  pen.strokeStyle = "rgba(16,32,28,0.5)";
  pen.beginPath();
  for (let d = -h; d < w; d += width * 0.02) {
    pen.moveTo(x + d, y + h);
    pen.lineTo(x + d + h, y);
  }
  pen.stroke();
  pen.fillStyle = "rgba(230,236,238,0.82)";
  pen.strokeStyle = "#10201c";
  pen.lineWidth = thick;
  const box = (bx: number, by: number, bw: number, bh: number) => {
    pen.fillRect(x + bx * w, y + by * h, bw * w, bh * h);
    pen.strokeRect(x + bx * w, y + by * h, bw * w, bh * h);
  };
  if (made.tool === "furnish") {
    // A sofa, a table and a lamp, seen from the front.
    for (const [bx, by, bw, bh] of [[0.14, 0.42, 0.46, 0.2], [0.1, 0.52, 0.07, 0.24], [0.57, 0.52, 0.07, 0.24], [0.16, 0.6, 0.42, 0.13], [0.26, 0.8, 0.26, 0.05], [0.29, 0.85, 0.02, 0.1], [0.47, 0.85, 0.02, 0.1], [0.77, 0.3, 0.012, 0.52], [0.73, 0.2, 0.09, 0.13], [0.745, 0.81, 0.06, 0.02]] as const) box(bx, by, bw, bh);
  } else for (let i = 0; i < 4; i++) box(0.06 + i * 0.225, 0.52, 0.2, 0.36);
  pen.restore();
  drawTexts(pen, width, height, [{ id: "test", kind: "room", text: says.title, at: [made.area[0] + made.area[2] / 2, made.area[1] + made.area[3] * 0.16] }], faces);
}
