import { openPersonFile } from "@ljuset/server";
import { database, files } from "@/lib/server";
import { currentSession, staffSession } from "@/lib/session";

/** A voice message or a client's own picture. The database decides whether this person may open it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await currentSession();
  const db = database();
  const found = session && db ? await openPersonFile(db, files, id, session.personId, !!(await staffSession())) : undefined;
  if (!found) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(found.bytes), { headers: { "Content-Type": found.type, "Content-Length": String(found.bytes.length), "Cache-Control": "private, max-age=3600" } });
}
