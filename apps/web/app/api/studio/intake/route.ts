import { addIntakePicture } from "@ljuset/server";
import { answer, forStaff, no, readBytes } from "@/lib/api";
import { files } from "@/lib/server";

export const dynamic = "force-dynamic";
/** A floor plan or an idea for a picture, for the one the presentation is made for. */
export const POST = forStaff(async ({ db, session, request }) => {
  const client = new URL(request.url).searchParams.get("for") ?? "";
  const bytes = await readBytes(request, 40e6);
  if (!bytes) return no("large", 413);
  const made = await addIntakePicture(db, files, session.personId, client, bytes).catch(() => undefined);
  return made ? answer(made) : no("file", 415);
});
