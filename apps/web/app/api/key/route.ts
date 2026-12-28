import { readGuest } from "@ljuset/domain";
import { useKey as openWithKey, readSession, worksHere } from "@ljuset/server";
import { answer, guard, no, readJson } from "@/lib/api";
import { database } from "@/lib/server";
import { caller, currentSession, device, hasAccounts, keepSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Turns a key. Looking at the page does nothing; only this does. */
export const POST = (request: Request) =>
  guard(async () => {
    if (!hasAccounts()) return no("closed", 404);
    const { code, guest } = (await readJson(request)) as { code?: unknown; guest?: unknown };
    const signedIn = (await currentSession())?.personId;
    const opened = await openWithKey(database()!, String(code ?? ""), await caller(), { signedIn, device: await device(), ...(guest === undefined ? {} : { guest: readGuest(guest, "guest") }) });
    if (opened.status !== "open") return answer({ status: opened.status }, opened.status === "wait" ? 429 : 410);
    if (!opened.token) return answer({ status: "open", staff: false });
    const session = await readSession(database()!, opened.token);
    const staff = worksHere(session);
    await keepSession(opened.token, staff);
    return answer({ status: "open", staff });
  });
