import { after } from "next/server";
import { tellPhones } from "@/lib/push";
import { readMore, readSource } from "@/lib/sync";
import { sameSecret } from "@ljuset/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Called by the schedule in vercel.json: every hour from morning to evening, and once at night. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 24 || !sameSecret(given, `Bearer ${secret}`)) return new Response(null, { status: 404 });
  const result = await readSource("schedule");
  if (!result) return Response.json({ status: "no database" }, { status: 503 });
  tellPhones();
  // Reading a scanned document takes a while, and nobody has to wait for it.
  after(() => readMore().catch((error: unknown) => console.error("the documents or the sources were not read", error)));
  return Response.json(result, { status: result.status === "failed" ? 502 : 200 });
}
