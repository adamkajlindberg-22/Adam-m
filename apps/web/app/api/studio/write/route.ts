import { readAskedText, writeDraft, writingState } from "@ljuset/server";
import { answer, forStaff, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = forStaff(async ({ db, session }) => answer({ can: (await writingState(db, session.personId)) === "on" }));

/** A draft of a text. The browser holds it against the facts before Adam sees it, and it is not kept here. */
export const POST = forStaff(async ({ db, session, request }) => {
  const made = await writeDraft({ db, person: session.personId, asked: readAskedText(await readJson(request)), signal: request.signal });
  return "why" in made ? answer({ error: "model", why: made.why }, 409) : answer(made);
});
