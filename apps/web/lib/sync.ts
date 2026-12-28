import "server-only";
import type { SyncRun } from "@ljuset/domain";
import { ADAM, ADAM_ID, announceMoves, maklarringenSource, openCircle, openLibrary, syncOnce } from "@ljuset/server";
import { refreshPages } from "./data";
import { database, files } from "./server";

/** SOURCE_ORIGIN lets the tests stand in for Mäklarringen's site. Leave it unset everywhere else. */
export async function readSource(startedBy: SyncRun["startedBy"]) {
  const db = database();
  if (!db) return undefined;
  const before = await openLibrary(db);
  const result = await syncOnce({ db, files, source: maklarringenSource(ADAM.profile, process.env.SOURCE_ORIGIN || undefined), agentId: ADAM.id, startedBy });
  if (result.status === "ok") {
    refreshPages();
    // Those who have signed up for a viewing that moved are told, in the way they have chosen.
    const after = await openLibrary(db);
    await db.as("portal_studio", (q) => announceMoves(q, before, after), ADAM_ID);
  }
  // Whoever is past the time Adam and Mäklarringen have decided is forgotten, whether or not Adam looks in today.
  await openCircle(db, ADAM_ID, files);
  return result;
}
