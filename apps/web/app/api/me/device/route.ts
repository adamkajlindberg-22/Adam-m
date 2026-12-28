import { dropPhone, keepPhone, readPhone } from "@ljuset/server";
import { forClient, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";
/** The phone that may be told things. It goes away with the session, or when the client no longer wants to be told. */
export const POST = forClient(async ({ db, session, request }) => {
  await keepPhone(db, session, readPhone(await readJson(request)));
  return new Response(null, { status: 204 });
});
export const DELETE = forClient(async ({ db, session }) => {
  await dropPhone(db, session);
  return new Response(null, { status: 204 });
});
