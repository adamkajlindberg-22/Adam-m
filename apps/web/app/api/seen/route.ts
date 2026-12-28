import { InputError } from "@ljuset/domain";
import { countView, worksHere } from "@ljuset/server";
import { guard, no, readJson } from "@/lib/api";
import { database } from "@/lib/server";
import { caller, currentSession, hasAccounts } from "@/lib/session";

export const dynamic = "force-dynamic";
/** One more opening of a home's page. Neither who it was nor where they came from is kept. */
export const POST = (request: Request) =>
  guard(async () => {
    if (!hasAccounts()) return no("closed", 404);
    const { listingId } = ((await readJson(request)) ?? {}) as { listingId?: unknown };
    if (typeof listingId !== "string" || !listingId || listingId.length > 80) throw new InputError("listingId");
    const session = await currentSession();
    // Adam looking at his own homes is no sign of interest.
    if (!worksHere(session)) await countView(database()!, listingId, await caller(), session?.personId);
    return new Response(null, { status: 204 });
  });
