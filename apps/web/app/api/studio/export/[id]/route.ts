import { exportPictures, openLibrary } from "@ljuset/server";
import { database, files, letters } from "@/lib/server";
import { staffSession } from "@/lib/session";

export const maxDuration = 60;

/** Every picture of a home in one bundle, with the labels drawn in. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await staffSession();
  const db = database();
  if (!session || !db) return new Response(null, { status: 401 });
  letters();
  const out = await exportPictures({ files, library: await openLibrary(db, session.personId), listingId: (await params).id });
  if (!out) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(out.bytes), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${out.name}"`, "Content-Length": String(out.bytes.length), "Cache-Control": "private, no-store" } });
}
