import { readClientCommand } from "@ljuset/domain";
import { forgetPerson, openOwn, runClient, worksHere } from "@ljuset/server";
import { answer, forClient, no, readJson } from "@/lib/api";
import { files } from "@/lib/server";
import { dropSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const GET = forClient(async ({ db, session }) => answer(await openOwn(db, session.personId)));
export const POST = forClient(async ({ db, session, request }) => answer(await runClient(db, session.personId, readClientCommand(await readJson(request)), files)));
/** Signs out, or with `?all` removes the account and everything in it. */
export const DELETE = forClient(async ({ db, session, request }) => {
  if (new URL(request.url).searchParams.has("all")) {
    if (worksHere(session)) return no("forbidden", 403);
    await forgetPerson(db, session.personId, session.personId, files);
  }
  await dropSession();
  return new Response(null, { status: 204 });
});
