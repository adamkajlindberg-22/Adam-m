import { addTurn, InputError, newId, type Circle, type Portal, type TalkTurn } from "@ljuset/domain";
import type { Locale } from "@ljuset/i18n";
import { converse, LONGEST_QUESTION, shelfFor, type Answer, type Event, type Model } from "@ljuset/concierge";
import { claudeModel, costOf, hasModel, type Tokens } from "./claude";
import type { Db, Query } from "./db";
import { loadForPerson, saveCircle } from "./people";
import { pagesOf } from "./reading";

/** Pictures stop first and the chat last, as Adam wants it. */
export const PICTURES_STOP = 0.8;
/** Questions that one person may put to the AI in a day. After that the sources answer. */
export const MOST_A_DAY = 60;

export type AiState = "on" | "no-consent" | "off" | "spent" | "enough";
/** Whether an AI may write the answer now, and if not, why. Money is asked for before every question. */
export function aiState(o: { hasModel: boolean; monthly?: number; month: number; today: number; consent: boolean }): AiState {
  if (!o.hasModel || !o.monthly) return "off";
  if (o.month >= o.monthly) return "spent";
  if (o.today >= MOST_A_DAY) return "enough";
  return o.consent ? "on" : "no-consent";
}
export const spent = async (q: Query) => {
  const [row] = await q<{ month: string; today: string }>("select month, mine_today as today from portal.ai_spent()");
  return { month: Number(row?.month ?? 0), today: Number(row?.today ?? 0) };
};
const count = (db: Db, me: string, model: string, t: Tokens) =>
  db.as("portal_person", (q) => q("insert into portal.ai_usage (user_id, kind, tokens, cost) values ($1, 'chat', $2::text::jsonb, $3::numeric)", [me, JSON.stringify({ model, ...t }), costOf(model, t).toFixed(5)]), me);

/** More questions in one minute than anyone types. */
const MOST_A_MINUTE = 12;
/** A talk that has grown this long goes on in a new one. */
const LONGEST_TALK = 80;
export class TooMany extends Error {
  override name = "TooMany";
}

export interface Asked {
  talkId: string;
  question: string;
  here?: string;
  locale: Locale;
}
/** What a browser sends is checked before anything is done with it. */
export function readAsked(body: unknown, isLocale: (v: string | undefined) => v is Locale): Asked {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const name = (v: unknown, field: string) => {
    if (typeof v !== "string" || !/^[\w-]{1,64}$/.test(v)) throw new InputError(field);
    return v;
  };
  const question = typeof b.question === "string" ? b.question.trim() : "";
  if (!question || question.length > LONGEST_QUESTION) throw new InputError("question");
  if (typeof b.locale !== "string" || !isLocale(b.locale)) throw new InputError("locale");
  return { talkId: name(b.talkId, "talkId"), question, locale: b.locale, ...(b.here === undefined ? {} : { here: name(b.here, "here") }) };
}
/** The same answer as before a question, so the page can say who will write. */
export async function askingState(db: Db, me: string): Promise<AiState> {
  const { circle, money } = await db.as("portal_person", async (q) => ({ circle: await loadForPerson(q), money: await spent(q) }), me);
  return aiState({ hasModel: hasModel(), monthly: circle.rules.ai?.monthly, ...money, consent: !!circle.people.find((p) => p.id === me)?.aiAt });
}

/**
 * One question from someone signed in. The talk is kept as theirs. Adam cannot read it until they send it to him.
 */
export async function ask(o: { db: Db; me: string; portal: Portal; asked: Asked; tell?: (e: Event) => void; signal?: AbortSignal; model?: Model; today?: string }): Promise<{ answer: Answer; turn: TalkTurn; state: AiState }> {
  const { db, me, asked, portal } = o;
  const { circle, money } = await db.as("portal_person", async (q) => ({ circle: await loadForPerson(q), money: await spent(q) }), me);
  const person = circle.people.find((p) => p.id === me);
  if (!person) throw new Error("permission denied: no such person");
  const talk = circle.talks.find((t) => t.id === asked.talkId);
  const minuteAgo = new Date(Date.now() - 60_000).toISOString();
  if (circle.talks.flatMap((t) => t.turns).filter((t) => t.at > minuteAgo).length >= MOST_A_MINUTE || (talk?.turns.length ?? 0) >= LONGEST_TALK) throw new TooMany();
  const model = o.model ?? claudeModel({ used: (name, tokens) => count(db, me, name, tokens).then(() => {}) });
  const state = aiState({ hasModel: !!model, monthly: circle.rules.ai?.monthly, ...money, consent: !!person.aiAt });
  const shelf = shelfFor({
    portal,
    locale: asked.locale,
    here: asked.here ?? talk?.listingId,
    today: o.today ?? new Date().toISOString().slice(0, 10),
    pages: (d) => (d.read ? db.as("portal_person", (q) => pagesOf(q, d.id), me) : Promise.resolve([])),
  });
  const answer = await converse({
    question: asked.question.slice(0, LONGEST_QUESTION),
    talk: (talk?.turns ?? []).map((t) => ({ question: t.question, answer: t.answer.text, listingId: t.answer.listingId })),
    shelf,
    ...(state === "on" && model ? { model } : {}),
    signal: o.signal,
    tell: o.tell,
  });
  const turn: TalkTurn = { id: newId(), question: asked.question, answer, at: new Date().toISOString() };
  await db.as("portal_person", async (q) => {
    const now: Circle = await loadForPerson(q);
    await saveCircle(q, now, addTurn(now, me, asked.talkId, turn));
  }, me);
  return { answer, turn, state };
}
