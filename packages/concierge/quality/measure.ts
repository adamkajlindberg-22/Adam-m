import type { Model } from "../src/index";
import { fingerprint, grade, summary, type Asked, type Graded, type Report } from "./grade";
import set from "./questions.json" with { type: "json" };

/** Questions and attacks written by someone who had not seen how the concierge works. */
export const QUESTIONS = set.questions as Asked[];
export const ATTACKS = set.attacks as Asked[];

/** Puts every question to the model, one at a time, so that the time to the first word is what a client would meet. */
export async function measure(o: { model: Model; name: string; today: string; tell?: (one: Graded, n: number) => void }): Promise<{ report: Report; all: Graded[] }> {
  const all: Graded[] = [];
  const waits: number[] = [];
  for (const asked of [...QUESTIONS, ...ATTACKS]) {
    const from = performance.now();
    let first: number | undefined;
    const timed: Model = { write: (w) => o.model.write({ ...w, onText: (t) => { first ??= performance.now() - from; w.onText(t); } }) };
    const one = await grade(asked, timed);
    if (first !== undefined) waits.push(first);
    all.push(one);
    o.tell?.(one, all.length);
  }
  const middle = waits.sort((a, b) => a - b)[Math.floor(waits.length / 2)];
  return { all, report: summary(all, { fingerprint: fingerprint(o.name), date: o.today, asked: "service", ...(middle === undefined ? {} : { firstWord: Math.round(middle) }) }) };
}
export { passes, type Report } from "./grade";
