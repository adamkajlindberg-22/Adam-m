import { beginPhone, endOtherSessions, factorsOf, showPhoneCode, worksHere } from "@ljuset/server";
import { answer, forClient, no, readJson } from "@/lib/api";
import { portalSecret } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The second thing: a code from an app on the phone. Passkeys have a door of their own. */
export const GET = forClient(async ({ db, session }) => answer({ ...(await factorsOf(db, session.personId)), level: session.level, name: session.name }));
export const POST = forClient(async ({ db, session, request }) => {
  if (!worksHere(session)) return no("forbidden", 403);
  const body = (await readJson(request)) as { do?: unknown; code?: unknown };
  if (body.do === "begin") {
    const secret = await beginPhone(db, session, portalSecret()!);
    return secret ? answer({ secret }) : no("forbidden", 403);
  }
  if (body.do === "others") {
    if (session.level < 2) return no("forbidden", 403);
    await endOtherSessions(db, session);
    return answer({ result: "done" });
  }
  const result = await showPhoneCode(db, session, portalSecret()!, String(body.code ?? ""));
  return answer({ result }, result === "open" ? 200 : result === "wait" ? 429 : 401);
});
