import { addReceipt } from "@ljuset/server";
import { answer, forClient, no, readBytes } from "@/lib/api";
import { files } from "@/lib/server";

export const dynamic = "force-dynamic";
/** A receipt for the client's book of value. Nobody else can open it, and that goes for Adam too. */
export const POST = forClient(async ({ db, session, request }) => {
  const bytes = await readBytes(request, 20e6);
  if (!bytes) return no("large", 413);
  const made = await addReceipt(db, files, session.personId, bytes).catch(() => undefined);
  return made ? answer(made) : no("file", 415);
});
