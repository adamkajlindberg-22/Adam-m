import { safePath } from "@ljuset/server";
import { getPortal } from "@/lib/data";
import { files } from "@/lib/server";

/** Our own copy of a document. Only one that belongs to a home on the pages can be opened. */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const path = `documents/${name}`;
  const { homes } = await getPortal("sv");
  const document = homes.flatMap((h) => h.documents).find((d) => d.own && d.url === `/dokument/${name}`);
  const bytes = document && safePath(path) ? await files.read(path) : undefined;
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(document!.name)}.pdf`,
      "Cache-Control": "private, max-age=600",
    },
  });
}
