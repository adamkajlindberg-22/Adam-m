import { addDocument, addPicture, runCommand } from "@ljuset/server";
import { database, files } from "@/lib/server";
import { hasSession } from "@/lib/studio-session";

export const dynamic = "force-dynamic";
const MAX = 40e6;
const no = (error: string, status: number) => Response.json({ error }, { status });

/** A picture or a PDF from Adam's phone or computer. Pictures are turned upright and freed from place and time. */
export async function POST(request: Request) {
  if (!(await hasSession())) return no("closed", 401);
  const db = database();
  if (!db) return no("database", 503);
  const kind = new URL(request.url).searchParams.get("kind");
  if (kind !== "photo" && kind !== "floorplan" && kind !== "document") return no("input", 400);
  if (Number(request.headers.get("content-length") ?? 0) > MAX) return no("large", 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX) return no("large", 413);
  try {
    if (kind === "document") {
      const kept = await addDocument(bytes, files);
      await runCommand(db, { do: "document", ...kept });
      return Response.json(kept);
    }
    const kept = await addPicture(bytes, files, kind === "floorplan");
    await runCommand(db, { do: "picture", ...kept });
    return Response.json(kept);
  } catch (error) {
    console.error("upload", error);
    return no("file", 415);
  }
}
