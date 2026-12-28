import { closeSession, hasSession, openSession, studioExists } from "@/lib/studio-session";

export const dynamic = "force-dynamic";
export const GET = async () => Response.json({ exists: studioExists(), open: await hasSession() }, { headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { key?: unknown };
  const result = await openSession(body.key);
  return Response.json({ result }, { status: result === "open" ? 200 : result === "wait" ? 429 : 401 });
}
export async function DELETE() {
  await closeSession();
  return new Response(null, { status: 204 });
}
