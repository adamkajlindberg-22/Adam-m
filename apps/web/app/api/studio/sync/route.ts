import { openLibrary } from "@ljuset/server";
import { answer, forStaff, no } from "@/lib/api";
import { readSource } from "@/lib/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** "Fetch now" in the Studio. The answer is the library afterwards, whose log tells how it went. */
export const POST = forStaff(async ({ db, session }) => ((await readSource("adam")) ? answer(await openLibrary(db, session.personId)) : no("database", 503)));
