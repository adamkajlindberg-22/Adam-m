import { AREA_KEYS, AREA_NAMES, type Home } from "@ljuset/domain";
import { sentenceGuard } from "./guard";
import { figuresIn, type Figure } from "@ljuset/domain";
import { SYSTEM, TOOLS, wrap, wrapQuestion } from "./prompt";
import { areaMetrics, areaSchools, areaWords, association, contextOf, cost, factsForTool, homes, knowledge, near, saleTax, searchDocuments, type Ctx } from "./tools";
import { NoModel, type Answer, type Evidence, type Event, type Model, type Next, type Part, type Shelf, type Turn } from "./types";
import { gather, homesNamed, type Gathered } from "./understand";

export const LONGEST_QUESTION = 1000;
/** Earlier turns that go along, so that "and the fee?" can be understood. */
const REMEMBERED = 6;

/**
 * Answers one question. The code finds the sources first. A model may then write the answer from them; without one
 * the sources' own words are the answer, so a question never goes unanswered because a service is down or the budget is spent.
 */
export async function converse(o: { question: string; talk?: Turn[]; shelf: Shelf; model?: Model; signal?: AbortSignal; tell?: (event: Event) => void }): Promise<Answer> {
  const { question, talk = [], shelf, model, signal } = o;
  const tell = o.tell ?? (() => {});
  const c = contextOf(shelf);
  const found = await gather(c, question, talk);
  // What it will not do is said in fixed words. No model gets to rephrase them.
  const settled = !model || (!!found.bound && found.bound !== "future");
  let answer: Answer | undefined;
  if (!settled) {
    try {
      answer = await written(c, found, { ...o, talk, model, signal, tell });
    } catch (error) {
      if (signal?.aborted || !(error instanceof NoModel)) throw error;
    }
  }
  if (!answer) {
    answer = fromSources(found, c);
    tell({ type: "text", text: answer.text });
  }
  tell({ type: "done", answer });
  return answer;
}

/** The sources' own words, the best first. */
export function fromSources({ best, home }: Gathered, { t }: Pick<Ctx, "t">): Answer {
  // What may miss the question is shown only when there is nothing better, and says so itself.
  const shown = best.filter((e, i) => !i || (!e.near && (i < 2 || e.source.kind === "home")));
  const maybe = shown[0]?.near ? [t("Det här är det närmaste jag hittar, men det svarar kanske inte på din fråga.", "This is the closest I find, but it may not answer your question.")] : [];
  // The concierge's own words about itself are no source. What they lean on, if anything, is.
  const cited = shown.filter((e) => cites(e).length);
  const mark = (e: Evidence) => (cited.includes(e) ? ` [${cited.indexOf(e) + 1}]` : "");
  const lines = shown.flatMap((e, i) => {
    const own = isOwn(e);
    const detail = i ? undefined : e.detail;
    return [`${e.say}${own && detail ? "" : mark(e)}`, ...(detail ? [`${detail}${own ? mark(e) : ""}`] : [])];
  });
  return finish([...maybe, ...lines].join("\n\n"), cited, shown, home, "sources");
}
const isOwn = (e: Evidence) => e.source.ref.startsWith("bound:") || e.source.ref === "none";
const cites = (e: Evidence) => (isOwn(e) ? (e.also ?? []) : [e.source, ...(e.also ?? [])]);

function finish(text: string, cited: Evidence[], used: Evidence[], home: Home | undefined, by: Answer["by"], withheld = 0): Answer {
  const next: Next | undefined = used.find((e) => e.next)?.next;
  return {
    text,
    sources: cited.map(cites),
    parts: used.flatMap((e): Part[] => (e.part ? [e.part] : [])).slice(0, 2),
    ...(next ? { next } : {}),
    by,
    ...(home ? { listingId: home.id } : {}),
    ...(withheld ? { withheld } : {}),
  };
}

async function written(c: Ctx, found: Gathered, o: { question: string; talk: Turn[]; model: Model; signal?: AbortSignal; tell: (e: Event) => void }): Promise<Answer> {
  const { shelf, t } = c;
  const all = [...found.best, ...found.more].filter((e) => e.source.ref !== "none");
  let known: Figure[] = [];
  const learn = (texts: string[]) => { known = known.concat(texts.flatMap(figuresIn)); };
  learn([o.question, shelf.today, String(Number(shelf.today.slice(8))), ...all.flatMap((e) => [e.text, e.say, e.detail ?? "", e.source.title, String(e.source.page ?? ""), e.source.date ?? ""])]);
  // Figures that came up earlier in the talk were let through then, and may be spoken of again.
  learn(o.talk.slice(-REMEMBERED).map((x) => x.answer));
  const guard = sentenceGuard(() => known, () => all.length, (text) => o.tell({ type: "text", text }));

  const run = async (name: string, input: unknown): Promise<string> => {
    o.tell({ type: "looking", at: name });
    const got = await useTool(c, name, input, found.home);
    if (!got.length) return "Nothing was found. Do not guess.";
    const from = all.length + 1;
    all.push(...got);
    learn(got.flatMap((e) => [e.text, e.source.title, String(e.source.page ?? ""), e.source.date ?? ""]));
    return wrap(got, from);
  };
  await o.model.write({
    system: SYSTEM,
    talk: [
      ...o.talk.slice(-REMEMBERED).flatMap((x) => [{ role: "user" as const, content: x.question }, { role: "assistant" as const, content: x.answer.replace(/\s*\[\d+\]/g, "") }]),
      { role: "user", content: wrapQuestion(o.question, wrap(all, 1), { today: shelf.today, language: shelf.locale === "sv" ? "Swedish" : "English", home: found.home?.address }) },
    ],
    tools: TOOLS,
    run,
    onText: guard.write,
    signal: o.signal,
  });
  const { text, withheld } = guard.end();
  if (!text) throw new NoModel("The model gave no answer that stands on a source");
  // Only the sources that were used are shown, numbered in the order they are met.
  const order: number[] = [];
  const renumbered = text.replace(/\[(\d+)\]/g, (_, n: string) => {
    const at = Number(n) - 1;
    if (!order.includes(at)) order.push(at);
    return `[${order.indexOf(at) + 1}]`;
  });
  const used = order.map((i) => all[i]!);
  const note = withheld ? `\n\n${t("En mening är borttagen, eftersom en siffra i den inte stod i någon källa.", "One sentence was taken out, because a figure in it stood in no source.")}` : "";
  return finish(renumbered + note, used, used.length ? used : found.best, found.home, "ai", withheld);
}

const str = (v: unknown) => (typeof v === "string" && v.length <= 300 ? v.trim() : undefined);
const num = (v: unknown, most = 1e9) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= most ? v : undefined);
/** What a model asks for is checked like anything else that comes from outside. */
export async function useTool(c: Ctx, name: string, input: unknown, about?: Home): Promise<Evidence[]> {
  const i = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const asked = str(i.home);
  const home = asked ? homesNamed(asked.toLocaleLowerCase("sv"), c.shelf.homes)[0] : about;
  const some = (...all: (Evidence | undefined)[]) => all.filter((e): e is Evidence => !!e);
  switch (name) {
    case "look_up_home":
      return home ? [factsForTool(c, home)] : [homes(c)];
    case "search_documents":
      return home && str(i.query) ? searchDocuments(c, home, str(i.query)!, 4) : [];
    case "association_review":
      return home ? some(association(c, home)) : [];
    case "search_knowledge":
      return str(i.query) ? knowledge(c, str(i.query)!, 3).filter((h) => h.covers >= 0.25).map((h) => h.evidence) : [];
    case "monthly_cost":
      return some(cost(c, home, { price: num(i.price), down: num(i.down_payment), loan: num(i.loan), interest: num(i.interest_percent, 30), buyers: num(i.buyers, 4) }));
    case "sale_tax": {
      const [sold, bought] = [num(i.sold), num(i.bought)];
      return sold !== undefined && bought !== undefined ? [saleTax(c, { sold, bought, costs: num(i.costs), improvements: num(i.improvements), next: num(i.next_home) })] : [];
    }
    case "area_facts": {
      const area = AREA_KEYS.find((k) => AREA_NAMES[k] === i.area);
      const topic = str(i.about) ?? "";
      if (!area) return [];
      return some(/skol|school/i.test(topic) ? areaSchools(c, area) : (areaMetrics(c, area, topic) ?? areaMetrics(c, area, "population")), areaWords(c, area));
    }
    case "nearby":
      return home ? some(near(c, home, "both")) : [];
    case "list_homes":
      return [homes(c, str(i.wish))];
    default:
      return [];
  }
}
