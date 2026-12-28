/**
 * Finding text by words, in Swedish and English, without any service. Words are cut to their stem, and a long word
 * also meets the compounds it is part of: "avgift" finds "årsavgiften", which is half the art in Swedish.
 */
const STOP = new Set(
  `och att det som en på är av för med till den har de ett om men var jag vi du ni man sig så när hur vad vem vilka vilken vilket kan ska skulle vill får finns nu där här min mitt mina din ditt dina sin sitt sina era ert er vår vårt våra inte eller från under över efter innan vid hos mot mellan utan då än bara också även mycket mer mest många någon något några ingen inget inga alla allt detta denna dessa blir bli blev vara varit göra gör gjort måste behöver bör brukar ens ju väl ha hade hon han dom dem mig dig oss er sen sedan i o å
   the a an and or of to in on at for with is are was be been do does did how what when where who which why can could should would will may might must i you we they it its my your our this that these those there here from by as if not no any some much many more most about into than then so have has had get me us one`.split(/\s+/),
);
const SUFFIXES = ["arnas", "ernas", "ornas", "arna", "erna", "orna", "arens", "aren", "ande", "ende", "ingen", "ens", "ets", "ade", "are", "ast", "ing", "en", "et", "er", "ar", "or", "ad", "an", "na", "s", "a", "e", "t", "n"];
/** Twice, since an ending often stands on another: avgift-er-na, amorter-ing. */
export function stem(word: string): string {
  let w = word;
  for (let i = 0; i < 2; i++) {
    const cut = SUFFIXES.find((s) => w.endsWith(s) && w.length - s.length >= 4);
    if (!cut) break;
    w = w.slice(0, -cut.length);
  }
  return w;
}
/** Written apart in one place and together in the next: "i andra hand", "andrahandsupplåtelse". */
const TOGETHER = /\bandra\s+hand(?!\p{L}{2})/gu;
export const wordsOf = (text: string): string[] => (text.toLocaleLowerCase("sv").replace(TOGETHER, "andrahand").match(/[\p{L}\d]+/gu) ?? []).filter((w) => !STOP.has(w) && (w.length > 1 || /\d/.test(w)));

export interface Field {
  text: string;
  weight: number;
}
interface Doc {
  terms: Map<string, number>;
  length: number;
}
export interface Hit<T> {
  item: T;
  score: number;
  /** How much of what was asked for that is there, from none to all. Rare words count more than common ones. */
  covers: number;
  /** How much the wording is like one that people have used before, from not at all to the same. */
  alike?: number;
  /** As `covers`, without the words that only make it a question. */
  subject?: number;
}
export type Index<T> = (query: string, most?: number) => Hit<T>[];

export function indexOf<T>(items: T[], fields: (item: T) => Field[]): Index<T> {
  const docs = items.map((item): Doc => {
    const terms = new Map<string, number>();
    let length = 0;
    for (const { text, weight } of fields(item))
      for (const w of wordsOf(text)) {
        const s = stem(w);
        terms.set(s, (terms.get(s) ?? 0) + weight);
        length += weight;
      }
    return { terms, length };
  });
  const usual = docs.reduce((n, d) => n + d.length, 0) / Math.max(1, docs.length);
  const every = new Map<string, number>();
  for (const d of docs) for (const t of d.terms.keys()) every.set(t, (every.get(t) ?? 0) + 1);
  /** The words of the documents that a word asked for can mean, each with how sure that is. */
  const meanings = (term: string): [string, number][] => {
    const found: [string, number][] = every.has(term) ? [[term, 1]] : [];
    if (term.length < 4) return found;
    for (const t of every.keys()) {
      if (t === term || t.length < 4) continue;
      if (t.includes(term)) found.push([t, t.startsWith(term) || t.endsWith(term) ? 0.7 : 0.45]);
      else if (term.includes(t) && t.length >= 5) found.push([t, 0.5]);
    }
    return found;
  };
  return (query, most = 5) => {
    const asked = [...new Set(wordsOf(query).map(stem))].map((term) => ({ term, as: meanings(term) }));
    const rare = (n: number) => Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
    const whole = asked.reduce((sum, { as }) => sum + rare(as.length ? Math.min(...as.map(([t]) => every.get(t)!)) : 0), 0);
    return docs
      .map((d, i): Hit<T> => {
        let score = 0;
        let covered = 0;
        for (const { as } of asked) {
          let best = 0;
          let sure = 0;
          for (const [t, how] of as) {
            const n = d.terms.get(t);
            if (!n) continue;
            const value = how * rare(every.get(t)!) * ((n * 2.2) / (n + 1.2 * (0.25 + (0.75 * d.length) / usual)));
            if (value > best) best = value;
            sure = Math.max(sure, how * rare(every.get(t)!));
          }
          score += best;
          covered += sure;
        }
        return { item: items[i]!, score, covers: whole ? Math.min(1, covered / whole) : 0 };
      })
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, most);
  };
}
