import { addPasskey, beginPasskey, beginSignIn, factorsOf, removePasskey, signInWithPasskey, readSession, worksHere } from "@ljuset/server";
import { texts } from "@ljuset/i18n";
import { answer, forClient, guard, no, readJson } from "@/lib/api";
import { database } from "@/lib/server";
import { caller, currentSession, device, hasAccounts, keepSession, site } from "@/lib/session";

export const dynamic = "force-dynamic";
export const GET = forClient(async ({ db, session }) => answer(await factorsOf(db, session.personId)));

/** Making a passkey and signing in with one. Both take two steps: a question from us, and the device's answer to it. */
export const POST = (request: Request) =>
  guard(async () => {
    if (!hasAccounts()) return no("closed", 404);
    const db = database()!;
    const body = (await readJson(request)) as { do?: string; challenge?: string; response?: never };
    const here = await site();
    if (body.do === "ask") return answer(await beginSignIn(db, here));
    if (body.do === "enter") {
      const done = await signInWithPasskey(db, here, String(body.challenge), body.response!, await caller(), await device()).catch(() => undefined);
      if (!done) return no("wrong", 401);
      const staff = worksHere(await readSession(db, done.token));
      await keepSession(done.token, staff);
      return answer({ staff });
    }
    const session = await currentSession();
    if (!session) return no("closed", 401);
    if (body.do === "begin") {
      const begun = await beginPasskey(db, session, here, texts("sv").say.brand);
      return begun ? answer(begun) : no("forbidden", 403);
    }
    const added = body.do === "add" && (await addPasskey(db, session, here, String(body.challenge), body.response!, await device()).catch(() => false));
    return added ? answer(await factorsOf(db, session.personId)) : no("wrong", 401);
  });
export const DELETE = forClient(async ({ db, session, request }) => ((await removePasskey(db, session, new URL(request.url).searchParams.get("id") ?? "")) ? answer(await factorsOf(db, session.personId)) : no("forbidden", 403)));
