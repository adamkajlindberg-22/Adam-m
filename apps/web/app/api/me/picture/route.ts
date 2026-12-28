import { addOwnPicture } from "@ljuset/server";
import { answer, forClient, no, readBytes } from "@/lib/api";
import { files } from "@/lib/server";

export const dynamic = "force-dynamic";
/** The client's own picture from a viewing. Nobody else can open it. */
export const POST = forClient(async ({ db, session, request }) => {
  const bytes = await readBytes(request, 40e6);
  if (!bytes) return no("large", 413);
  const made = await addOwnPicture(db, files, session.personId, bytes).catch(() => undefined);
  return made ? answer(made) : no("file", 415);
});
