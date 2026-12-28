import { InputError, readCommand } from "@ljuset/domain";
import { openLibrary, runCommand } from "@ljuset/server";
import { refreshPages } from "@/lib/data";
import { database } from "@/lib/server";
import { hasSession } from "@/lib/studio-session";

export const dynamic = "force-dynamic";
const closed = () => Response.json({ error: "closed" }, { status: 401 });
const hidden = { headers: { "Cache-Control": "no-store" } };

export async function GET() {
  if (!(await hasSession())) return closed();
  const db = database();
  return db ? Response.json(await openLibrary(db), hidden) : Response.json({ error: "database" }, { status: 503 });
}

/** One command, checked field by field before it reaches the database. */
export async function POST(request: Request) {
  if (!(await hasSession())) return closed();
  const db = database();
  if (!db) return Response.json({ error: "database" }, { status: 503 });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "input" }, { status: 415 });
  try {
    const library = await runCommand(db, readCommand(await request.json()));
    refreshPages();
    return Response.json(library, hidden);
  } catch (error) {
    if (error instanceof InputError || error instanceof SyntaxError) return Response.json({ error: "input", field: error.message }, { status: 400 });
    throw error;
  }
}
