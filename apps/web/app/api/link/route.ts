import { InputError, readEmail } from "@ljuset/domain";
import { askForLink } from "@ljuset/server";
import { answer, guard, no, readJson } from "@/lib/api";
import { database } from "@/lib/server";
import { caller, hasAccounts } from "@/lib/session";

export const dynamic = "force-dynamic";
/** Asks for a sign-in link. The answer never tells whether the address belongs to a client. */
export const POST = (request: Request) =>
  guard(async () => {
    if (!hasAccounts()) return no("closed", 404);
    const { email } = (await readJson(request)) as { email?: unknown };
    if (typeof email !== "string") throw new InputError("email");
    const status = await askForLink(database()!, readEmail(email, "email"), await caller());
    return answer({ status }, status === "wait" ? 429 : 200);
  });
