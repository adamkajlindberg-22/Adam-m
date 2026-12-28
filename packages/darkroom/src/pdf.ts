const A4 = { width: 595.28, height: 841.89 };

/** One picture on a whole page of A4, as a printer's shop wants it. The picture goes in as it is, so nothing is lost. */
export function sheetOf(jpeg: Uint8Array, width: number, height: number, title: string): Uint8Array {
  const parts: Uint8Array[] = [];
  const starts: number[] = [];
  let at = 0;
  const bytes = (b: Uint8Array) => {
    parts.push(b);
    at += b.length;
  };
  const text = (t: string) => bytes(new TextEncoder().encode(t));
  const object = (body: () => void) => {
    starts.push(at);
    text(`${starts.length} 0 obj\n`);
    body();
    text("\nendobj\n");
  };
  // A title in any language is written as UTF-16 with a mark in front.
  const name = `FEFF${[...title].flatMap((c) => Array.from({ length: c.length }, (_, i) => c.charCodeAt(i).toString(16).padStart(4, "0"))).join("").toUpperCase()}`;
  const draw = `q ${A4.width} 0 0 ${A4.height} 0 0 cm /P Do Q`;
  text("%PDF-1.4\n%\u00e5\u00e4\u00f6\n");
  object(() => text("<< /Type /Catalog /Pages 2 0 R >>"));
  object(() => text("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
  object(() => text(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /XObject << /P 4 0 R >> >> /Contents 5 0 R >>`));
  object(() => {
    text(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    bytes(jpeg);
    text("\nendstream");
  });
  object(() => text(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  object(() => text(`<< /Title <${name}> >>`));
  const table = at;
  text(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map((s) => `${String(s).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${starts.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  const out = new Uint8Array(at);
  let o = 0;
  for (const p of parts) out.set(p, o), (o += p.length);
  return out;
}
