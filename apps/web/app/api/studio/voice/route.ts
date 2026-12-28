import { addVoice } from "@ljuset/server";
import { answer, forStaff, no, readBytes } from "@/lib/api";
import { files } from "@/lib/server";

export const dynamic = "force-dynamic";
/** A spoken message from Adam to one client. */
export const POST = forStaff(async ({ db, session, request }) => {
  const client = new URL(request.url).searchParams.get("for") ?? "";
  const bytes = await readBytes(request, 15e6);
  if (!bytes) return no("large", 413);
  const file = await addVoice(db, files, session.personId, client, bytes);
  return file ? answer({ file }) : no("file", 415);
});
