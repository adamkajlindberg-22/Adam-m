import { addDocument, addPicture, canStamp, openLibrary, runCommand } from "@ljuset/server";
import { answer, forStaff, no, readBytes } from "@/lib/api";
import { files } from "@/lib/server";

export const dynamic = "force-dynamic";

/** A picture or a PDF from Adam's phone or computer. Pictures are turned upright and freed from place and time. */
export const POST = forStaff(async ({ db, session, request }) => {
  const kind = new URL(request.url).searchParams.get("kind");
  if (kind !== "photo" && kind !== "floorplan" && kind !== "document") return no("input", 400);
  const bytes = await readBytes(request, 40e6);
  if (!bytes) return no("large", 413);
  try {
    if (kind === "document") {
      // A locked PDF cannot carry the reader's name, so it is stopped here and not when a client opens it.
      if (!(await canStamp(bytes))) return no("file", 415);
      const made = await addDocument(bytes, files);
      await runCommand(db, { do: "document", ...made }, session.personId);
      return answer(made);
    }
    const { versions } = await openLibrary(db, session.personId);
    const made = await addPicture(bytes, files, kind === "floorplan", (v) => versions[v]?.label);
    await runCommand(db, { do: "picture", ...made }, session.personId);
    return answer(made);
  } catch (error) {
    console.error("upload", error);
    return no("file", 415);
  }
});
