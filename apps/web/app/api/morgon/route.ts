import { letterHomes, morningLetter, records, zonedParts } from "@ljuset/domain";
import { ADAM_ID, openCircle, openLibrary, postLetter, remind, sameSecret } from "@ljuset/server";
import { getPortal } from "@/lib/data";
import { letterText } from "@/lib/letter";
import { tellPhones } from "@/lib/push";
import { database, files } from "@/lib/server";

export const dynamic = "force-dynamic";
const HOUR = 6;

/**
 * Called by the schedule in vercel.json. The schedule knows nothing about summer time, so it calls twice, and the
 * hour in Stockholm decides which of the calls does the work. Nothing is sent twice in a day.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 24 || !sameSecret(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response(null, { status: 404 });
  const db = database();
  if (!db) return Response.json({ status: "no database" }, { status: 503 });
  const now = new Date();
  if (zonedParts(now).hour < HOUR) return Response.json({ status: "early" });
  const reminded = await remind(db, ADAM_ID);
  tellPhones();
  const owner = (await openCircle(db, ADAM_ID, files)).people.find((p) => p.id === ADAM_ID);
  const to = owner?.email ?? (await getPortal("sv")).agent?.email;
  const library = await openLibrary(db);
  const address = (id: string) => records(library).find((r) => r.stored.listing.id === id)?.home.address ?? "";
  const letter = !!to && (await postLetter(db, ADAM_ID, to, (circle) => letterText(morningLetter(circle, letterHomes(library), now.toISOString()), owner?.language ?? "sv", address)));
  return Response.json({ status: "ok", reminded, letter });
}
