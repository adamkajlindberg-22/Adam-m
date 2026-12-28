import { openWithStudioKey, sameSecret } from "@ljuset/server";
import { answer, guard, no, readJson } from "@/lib/api";
import { database } from "@/lib/server";
import { caller, device, dropSession, keepSession, studioExists, studioKey } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The first of the two things the Studio asks for. By itself it opens nothing but the question for the second. */
export const POST = (request: Request) =>
  guard(async () => {
    if (!studioExists()) return no("closed", 404);
    const { key } = (await readJson(request)) as { key?: unknown };
    const result = await openWithStudioKey(database()!, typeof key === "string" && sameSecret(key, studioKey()!), await caller(), await device());
    if (result.status !== "open") return answer({ result: result.status }, result.status === "wait" ? 429 : 401);
    await keepSession(result.token, true);
    return answer({ result: "open" });
  });
export async function DELETE() {
  await dropSession();
  return new Response(null, { status: 204 });
}
