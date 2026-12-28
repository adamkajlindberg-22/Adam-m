import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { OVERVIEW, type DocumentPage } from "@ljuset/domain";

/** A page with fewer letters than this is a picture of a page. */
const SCANNED = 60;
/** A gap this many letters wide is a new column, which is what keeps a table readable as text. */
const COLUMN = 1.6;

interface Piece {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

/** Puts the pieces of one page back into lines, from the top down, with wide gaps kept as gaps. */
export function linesOf(pieces: Piece[]): string {
  const lines: { y: number; size: number; pieces: Piece[] }[] = [];
  for (const p of pieces) {
    if (!p.str.trim()) continue;
    const y = p.transform[5]!;
    const size = Math.hypot(p.transform[2]!, p.transform[3]!) || p.height || 10;
    const line = lines.find((l) => Math.abs(l.y - y) < Math.min(l.size, size) * 0.45);
    if (line) line.pieces.push(p);
    else lines.push({ y, size, pieces: [p] });
  }
  return lines
    .sort((a, b) => b.y - a.y)
    .map(({ size, pieces: row }) => {
      let text = "";
      let end: number | undefined;
      for (const p of row.sort((a, b) => a.transform[4]! - b.transform[4]!)) {
        const x = p.transform[4]!;
        const gap = end === undefined ? 0 : (x - end) / (size * 0.5);
        text += (gap > COLUMN ? "   " : gap > 0.3 && !/\s$/.test(text) && !/^\s/.test(p.str) ? " " : "") + p.str;
        end = x + p.width;
      }
      return text.replace(/[\u00a0\u2009\u202f]/g, " ").trimEnd();
    })
    .join("\n");
}

/**
 * The words of a document, page by page, so that an answer can say which page it came from.
 * A scanned page is read by eye, so to speak: those words are marked, since a figure can be misread.
 */
export async function readPages(bytes: Uint8Array): Promise<DocumentPage[]> {
  const { getDocumentProxy, renderPageAsImage } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const pages: DocumentPage[] = [];
  for (let page = 1; page <= pdf.numPages; page++) {
    const { items } = await (await pdf.getPage(page)).getTextContent();
    pages.push({ page, text: linesOf(items.filter((i): i is typeof i & Piece => "str" in i)) });
  }
  // A cover sheet from a signing service can have words of its own over a picture, so the letters are counted page by page.
  const blank = pages.filter((p) => p.text.replace(/[^\p{L}\d]/gu, "").length < SCANNED || !legible(p.text));
  if (!blank.length) return pages;
  const { createWorker, PSM } = await import("tesseract.js");
  const data = createRequire(import.meta.url).resolve("@tesseract.js-data/swe/package.json");
  const worker = await createWorker("swe", 1, { langPath: join(dirname(data), "4.0.0_best_int"), cacheMethod: "none" });
  try {
    // Statutes are often set in two columns, which the first way keeps apart. A table of figures wants the second.
    const columns = () => worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "0" });
    const table = () => worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" });
    for (const p of blank) {
      const read = async (width: number) => {
        const picture = await renderPageAsImage(pdf, p.page, { canvasImport: () => import("@napi-rs/canvas"), width, format: "png" });
        return (await worker.recognize(Buffer.from(picture))).data.text.replace(/[ \t]+$/gm, "").trim();
      };
      await columns();
      const text = await read(2200);
      if (text.length <= p.text.trim().length) continue;
      Object.assign(p, { text, scanned: true });
      if (!OVERVIEW.test(text)) continue;
      await table();
      Object.assign(p, { text: await read(2200), again: await read(2900) });
    }
  } finally {
    await worker.terminate();
  }
  const statutes = pages.slice(0, 3).some((p) => /stadgar/i.test(p.text));
  return pages.map((p) => ({ ...p, text: withoutPeople(p.scanned && statutes ? paragraphs(p.text) : p.text) }));
}

/** The sign for a paragraph is often read as an 8 or a dollar sign when it begins a line. */
const paragraphs = (text: string) => text.replace(/^(?:8|\$|S)\s?(\d{1,2})(?=\s+\p{Lu})/gmu, "§ $1");
/** Personal identity numbers, e-mail addresses and mobile numbers have no place in a search. The document itself is untouched. */
export const withoutPeople = (text: string) =>
  text
    .replace(/\b(?:19|20)?\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[-+ ]?\d{4}\b/g, "[borttaget]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[borttaget]")
    .replace(/(?:\+46|\b0)\s?7[02369](?:[\s-]?\d){7}\b/g, "[borttaget]");

/** Fonts without a table of letters come out as nonsense. Swedish prose has vowels and short common words. */
function legible(text: string): boolean {
  const words = text.toLowerCase().match(/\p{L}{2,}/gu) ?? [];
  if (words.length < 25) return true;
  return words.filter((w) => /[aeiouyåäö]/.test(w)).length / words.length > 0.8;
}
