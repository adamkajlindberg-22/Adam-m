import { addPicture, storePicture } from "@ljuset/server";
import { database, files } from "@/lib/server";
import { hasSession } from "@/lib/studio-session";

export const dynamic = "force-dynamic";
const MAX = 40e6;

/** A picture from Adam's phone or computer. It is turned upright, freed from place and time, and kept in several sizes. */
export async function POST(request: Request) {
  if (!(await hasSession())) return Response.json({ error: "closed" }, { status: 401 });
  const db = database();
  if (!db) return Response.json({ error: "database" }, { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX) return Response.json({ error: "large" }, { status: 413 });
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX) return Response.json({ error: "large" }, { status: 413 });
  let kept;
  try {
    kept = await addPicture(bytes, files, request.headers.get("x-kind") === "floorplan");
  } catch {
    return Response.json({ error: "picture" }, { status: 415 });
  }
  await storePicture(db, kept.id, kept.picture);
  return Response.json(kept);
}
