import { readCommand } from "@ljuset/domain";
import { openLibrary, runCommand } from "@ljuset/server";
import { answer, forStaff, readJson } from "@/lib/api";
import { refreshPages } from "@/lib/data";

export const dynamic = "force-dynamic";
export const GET = forStaff(async ({ db, session }) => answer(await openLibrary(db, session.personId)));
/** One command, checked field by field before it reaches the database. */
export const POST = forStaff(async ({ db, session, request }) => {
  const library = await runCommand(db, readCommand(await readJson(request)), session.personId);
  refreshPages();
  return answer(library);
});
