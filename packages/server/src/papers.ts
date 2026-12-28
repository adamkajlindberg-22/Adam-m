import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { Db } from "./db";

/** Reads one document as one person. Undefined when it does not exist, or when that person may not open it. */
export const openDocument = (db: Db, id: string, person?: string) =>
  db.as(
    person ? "portal_person" : "anon",
    async (q) => {
      const [row] = await q<{ level: string; document: { name: string; url: string } }>("select level, document from portal.document_access where document_id = $1", [id]);
      if (row && person && row.level !== "public") await q("select portal.note('open', 'documents', $1)", [id]);
      return row;
    },
    person,
  );

/** The standard letters know the western alphabets. Any other sign is written as a question mark rather than stopping the page. */
const plain = (text: string) => text.normalize("NFC").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");

/** Writes across and at the foot of every page who the copy was made for, so that it is clear where a copy came from. */
export async function stamp(bytes: Uint8Array, name: string, line: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(bytes);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize();
    const big = plain(name);
    const size = Math.min(54, (Math.hypot(width, height) * 0.62) / Math.max(1, font.widthOfTextAtSize(big, 1)));
    const long = font.widthOfTextAtSize(big, size);
    const tilt = Math.atan2(height, width);
    page.drawText(big, { x: width / 2 - (long / 2) * Math.cos(tilt), y: height / 2 - (long / 2) * Math.sin(tilt), size, font, color: rgb(0.18, 0.29, 0.36), opacity: 0.13, rotate: degrees((tilt * 180) / Math.PI) });
    page.drawText(plain(line), { x: 24, y: 14, size: 8, font, color: rgb(0.18, 0.29, 0.36), opacity: 0.9 });
  }
  return pdf.save();
}
/** Asked when a document is put in, so that Adam hears at once about one that cannot be stamped. */
export const canStamp = (bytes: Uint8Array) => PDFDocument.load(bytes).then(() => true, () => false);
