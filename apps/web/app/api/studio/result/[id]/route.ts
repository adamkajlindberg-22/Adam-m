import { openLibrary } from "@ljuset/server";
import { database, files } from "@/lib/server";
import { staffSession } from "@/lib/session";

/** What a model has given, for the Studio alone. It has no label yet, so it never leaves this door. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await staffSession();
  const db = database();
  const result = session && db ? (await openLibrary(db, session.personId)).results[(await params).id] : undefined;
  const bytes = result && (await files.read(result.path));
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" } });
}
