import { readSource } from "@/lib/sync";
import { sameSecret } from "@/lib/studio-session";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Called by the schedule in vercel.json: every hour from morning to evening, and once at night. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 24 || !sameSecret(given, `Bearer ${secret}`)) return new Response(null, { status: 404 });
  const result = await readSource("schedule");
  if (!result) return Response.json({ status: "no database" }, { status: 503 });
  return Response.json(result, { status: result.status === "failed" ? 502 : 200 });
}
