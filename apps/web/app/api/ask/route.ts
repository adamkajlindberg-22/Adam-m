import { isLocale } from "@ljuset/i18n";
import { ask, askingState, readAsked, TooMany } from "@ljuset/server";
import { answer, forClient, readJson } from "@/lib/api";
import { getPortalForMe } from "@/lib/data";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Whether an AI writes the answers for this person right now. */
export const GET = forClient(async ({ db, session }) => answer({ state: await askingState(db, session.personId) }));

/** One question. The answer comes line by line as it is written, and last the whole turn as it was kept. */
export const POST = forClient(async ({ db, session, request }) => {
  const asked = readAsked(await readJson(request), isLocale);
  const portal = await getPortalForMe(asked.locale);
  const gone = new AbortController();
  request.signal.addEventListener("abort", () => gone.abort());
  const text = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(to) {
      const tell = (event: object) => {
        if (!gone.signal.aborted) to.enqueue(text.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const { turn, state } = await ask({ db, me: session.personId, portal, asked, tell, signal: gone.signal });
        tell({ type: "kept", turn, state });
      } catch (error) {
        if (gone.signal.aborted) return;
        if (!(error instanceof TooMany)) console.error("a question was not answered", error);
        tell({ type: "failed", why: error instanceof TooMany ? "wait" : "network" });
      }
      if (!gone.signal.aborted) to.close();
    },
    cancel: () => gone.abort(),
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
});
