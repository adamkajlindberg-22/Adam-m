import { converse, NoModel, shelfFor, writeText, type Event, type Model } from "@ljuset/concierge";
import type { WriteAsked } from "@/studio/gateway";
import { newId, type DocumentPage, type Portal, type Talk, type TalkTurn } from "@ljuset/domain";
import type { Asked } from "@/client/gateway";
import type { Db } from "./store";

type Said = { role: "user" | "assistant"; content: string }[];
interface Tool {
  name: string;
  description: string;
  inputSchema: object;
  execute(input: Record<string, unknown>): Promise<string>;
}
/** Claude on the account of whoever has the link open. Asks for leave the first time. */
export interface Sample {
  (input: Said, options: { onText(o: { delta: string }): void; signal?: AbortSignal; tools?: Tool[]; cache: false }): Promise<{ text: string; truncated: boolean }>;
  limits(): Promise<{ tools?: { maxCount: number } }>;
}
/** The largest answer a tool may give. */
const MOST = 30_000;
/** These do not change while the page is open. */
const NEVER = ["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"];

const modelOf = (sample: Sample, onRefused: () => void): Model => ({
  async write({ system, talk, tools, run, onText, signal }) {
    const can = (await sample.limits().catch(() => undefined))?.tools;
    try {
      // There are no instructions apart from the talk here, so they go first in it.
      await sample([{ role: "user", content: system }, ...talk], {
        cache: false,
        signal,
        onText: ({ delta }) => onText(delta),
        ...(can ? { tools: tools.slice(0, can.maxCount).map((t) => ({ name: t.name, description: t.description, inputSchema: t.input, execute: async (input) => (await run(t.name, input)).slice(0, MOST) })) } : {}),
      });
    } catch (e) {
      const { code = "upstream_error" } = (e ?? {}) as { code?: string };
      if (code === "cancelled") throw e;
      if (NEVER.includes(code)) onRefused();
      throw new NoModel(code);
    }
  },
});

/** The same concierge as on the server, with the documents' words from the link's own store. */
export async function answer(o: { db: Db; portal: Portal; talk?: Talk; asked: Asked; sample?: Sample; onRefused(): void; tell(event: Event): void; signal: AbortSignal }): Promise<TalkTurn> {
  const { db, portal, talk, asked } = o;
  const shelf = shelfFor({
    portal,
    locale: asked.locale,
    here: asked.here ?? talk?.listingId,
    today: new Date().toISOString().slice(0, 10),
    pages: async (d) => (d.read ? (((await db.doc(`studio/pages-${d.id}`).get()).data()?.pages as DocumentPage[] | undefined) ?? []) : []),
  });
  const given = await converse({
    question: asked.question,
    talk: (talk?.turns ?? []).map((t) => ({ question: t.question, answer: t.answer.text, listingId: t.answer.listingId })),
    shelf,
    ...(o.sample ? { model: modelOf(o.sample, o.onRefused) } : {}),
    signal: o.signal,
    tell: o.tell,
  });
  return { id: newId(), question: asked.question, answer: given, at: new Date().toISOString() };
}

/** A draft for the text workshop. The browser takes out what does not hold, as it does with one from the server. */
export async function draftText(sample: Sample, asked: WriteAsked, onRefused: () => void): Promise<{ sv: string; en: string } | { why: "off" }> {
  const text = await writeText({ model: modelOf(sample, onRefused), ...asked }).catch(() => undefined);
  return text ?? { why: "off" };
}
