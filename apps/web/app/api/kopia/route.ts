import { backupFiles, backUp, sameSecret } from "@ljuset/server";
import { database, files } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Called by the schedule in vercel.json every night: a locked copy of the database and the files, somewhere else. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 24 || !sameSecret(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response(null, { status: 404 });
  const db = database();
  const to = backupFiles();
  const key = process.env.BACKUP_KEY;
  if (!db || !to || !key) return Response.json({ status: "not set up" }, { status: 503 });
  try {
    return Response.json({ status: "ok", ...(await backUp({ db, files, to, key })) });
  } catch (error) {
    console.error("no copy was made", error);
    return Response.json({ status: "failed" }, { status: 500 });
  }
}
