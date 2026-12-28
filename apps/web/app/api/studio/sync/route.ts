import { openLibrary } from "@ljuset/server";
import { database } from "@/lib/server";
import { hasSession } from "@/lib/studio-session";
import { readSource } from "@/lib/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** "Fetch now" in the Studio. The answer is the library afterwards, whose log tells how it went. */
export async function POST() {
  if (!(await hasSession())) return Response.json({ error: "closed" }, { status: 401 });
  if (!(await readSource("adam"))) return Response.json({ error: "database" }, { status: 503 });
  return Response.json(await openLibrary(database()!));
}
