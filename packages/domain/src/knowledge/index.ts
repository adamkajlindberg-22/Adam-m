import seed from "./entries.json" with { type: "json" };
import { indexOf, stem, wordsOf, type Index } from "./search";

import type { Entry, KnowledgeLayer } from "./types";

export * from "./guide";
export * from "./search";
export * from "./types";
export const ENTRIES = seed as Entry[];

export function entriesOf(layer?: KnowledgeLayer): Entry[] {
  if (!layer) return ENTRIES;
  const own = new Set([...layer.entries.map((e) => e.id), ...layer.hidden]);
  return [...layer.entries.filter((e) => !layer.hidden.includes(e.id)), ...ENTRIES.filter((e) => !own.has(e.id))];
}
/** Older than its source allows, so someone must read the source again. */
export const isStale = (e: Entry, today: string) => !!e.source && (Date.parse(today) - Date.parse(e.source.checkedAt)) / 86_400_000 > e.checkEveryDays;

/** Answers that someone has to look at: the page has changed since they were checked, or it was too long ago. */
export function entriesToCheck(o: { guide?: KnowledgeLayer; changed?: { url: string; checkedAt: string; lost: string[] }[] }, today: string): { entry: Entry; lost?: string[] }[] {
  return entriesOf(o.guide).flatMap((entry) => {
    const sources = [entry.source, ...(entry.more ?? [])].filter((s) => !!s);
    const now = o.changed?.find((c) => sources.some((s) => s.url === c.url && s.checkedAt < c.checkedAt.slice(0, 10)));
    return now ? [{ entry, lost: now.lost }] : isStale(entry, today) ? [{ entry }] : [];
  });
}

interface Shelved {
  index: Index<Entry>;
  /** The words of every way to ask, by entry. */
  asked: Map<Entry, Set<string>[]>;
  weight: (word: string) => number;
}
const shelves = new WeakMap<Entry[], Shelved>();
function shelve(entries: Entry[]): Shelved {
  // Both languages in one index: people mix them, and "bostadsrätt" has no English name.
  const index = indexOf(entries, (e) => [
    { text: `${e.title.sv} ${e.title.en}`, weight: 3 },
    { text: [...e.questions.sv, ...e.questions.en].join(" "), weight: 1.6 },
    { text: `${e.answer.sv} ${e.answer.en}`, weight: 1 },
    { text: `${e.detail.sv} ${e.detail.en}`, weight: 0.5 },
  ]);
  const asked = new Map(entries.map((e) => [e, [e.title.sv, e.title.en, ...e.questions.sv, ...e.questions.en].map((t) => new Set(wordsOf(t).map(stem)))]));
  const every = new Map<string, number>();
  for (const all of asked.values()) for (const w of new Set(all.flatMap((x) => [...x]))) every.set(w, (every.get(w) ?? 0) + 1);
  return { index, asked, weight: (w) => Math.log(1 + entries.length / (1 + (every.get(w) ?? 0))) };
}
/** "How long does it take" is the way a question is put, not what it is about. */
const FRAME = new Set(
  `lång långt långa tid tiden tar tag länge mycket stor stort hög högt låg lågt ofta går gå hemma riktigt typ liksom egentligen ungefär vanligt normalt kostar kosta kostnad kostnaden betala betalar betyder vet säger folk bra dåligt
  long time take takes much cost costs often usually really does pay mean people good`.split(/\s+/),
);
export function searchKnowledge(entries: Entry[], query: string, most = 4) {
  const shelf = shelves.get(entries) ?? shelve(entries);
  shelves.set(entries, shelf);
  const words = new Set(wordsOf(query).map(stem));
  const subject = wordsOf(query).filter((w) => !FRAME.has(w)).join(" ");
  const on = new Map(subject ? shelf.index(subject, entries.length).map((h) => [h.item, h.covers]) : entries.map((e) => [e, 1]));
  const sum = (all: Iterable<string>) => [...all].reduce((n, w) => n + shelf.weight(w), 0);
  // How people have asked about it before says more than how often a word stands in the text. Rare words weigh more.
  const alike = (known: Set<string>) => sum([...known].filter((w) => words.has(w))) / Math.max(1e-9, sum(new Set([...known, ...words])));
  return shelf
    .index(query, most * 3)
    .map((h) => {
      const near = Math.max(...shelf.asked.get(h.item)!.map(alike));
      return { ...h, alike: near, subject: on.get(h.item) ?? 0, score: h.score * (1 + 2 * near) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, most);
}
