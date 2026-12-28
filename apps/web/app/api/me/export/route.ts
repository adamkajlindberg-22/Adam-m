import { openOwn } from "@ljuset/server";
import { forClient } from "@/lib/api";

export const dynamic = "force-dynamic";
/** Everything the portal knows about the one who asks, in a form another program can read. */
export const GET = forClient(async ({ db, session }) => {
  const { cards: _c, keys: _k, observations: _o, applications: _a, messages: _m, rules: _r, ...mine } = await openOwn(db, session.personId);
  return new Response(JSON.stringify(mine, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="ljuset-hemma.json"', "Cache-Control": "no-store" } });
});
