import "server-only";
import type { SyncRun } from "@ljuset/domain";
import { ADAM, maklarringenSource, syncOnce } from "@ljuset/server";
import { refreshPages } from "./data";
import { database, files } from "./server";

/** SOURCE_ORIGIN lets the tests stand in for Mäklarringen's site. Leave it unset everywhere else. */
export async function readSource(startedBy: SyncRun["startedBy"]) {
  const db = database();
  if (!db) return undefined;
  const result = await syncOnce({ db, files, source: maklarringenSource(ADAM.profile, process.env.SOURCE_ORIGIN || undefined), agentId: ADAM.id, startedBy });
  if (result.status === "ok") refreshPages();
  return result;
}
