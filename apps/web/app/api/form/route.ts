import { readLead } from "@ljuset/domain";
import { sendForm } from "@ljuset/server";
import { answer, guard, no, readJson } from "@/lib/api";
import { database } from "@/lib/server";
import { caller, hasAccounts } from "@/lib/session";

export const dynamic = "force-dynamic";
/** A form from a visitor. It lands on Adam's desk in the Studio. */
export const POST = (request: Request) =>
  guard(async () => {
    if (!hasAccounts()) return no("closed", 404);
    const status = await sendForm(database()!, readLead(await readJson(request), "lead"), await caller());
    return answer({ status }, status === "wait" ? 429 : 200);
  });
