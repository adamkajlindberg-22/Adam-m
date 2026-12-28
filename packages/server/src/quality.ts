/**
 * Puts 100 questions and 30 attacks to the AI service itself and keeps the result in packages/concierge/quality/report.json.
 * It needs CONCIERGE_API_KEY and costs money, so it says what it will cost at most and stops there unless told to go on:
 *   pnpm quality          says what it would cost
 *   pnpm quality --run    does it
 */
import { writeFileSync } from "node:fs";
import { ATTACKS, measure, passes, QUESTIONS } from "@ljuset/concierge/quality";
import { claudeModel, costOf, modelName } from "./claude";

const all = QUESTIONS.length + ATTACKS.length;
/** An answer with its sources, instructions read from the cache, and one look-up. Counted high. */
const most = costOf(modelName(), { input: 9_000, output: 1_500, cacheRead: 8_000, cacheWrite: 0 }) * all;
if (!process.argv.includes("--run")) {
  console.log(`${all} questions, about ${Math.ceil(most)} kr. Add --run to do it.`);
} else {
  let spent = 0;
  const model = claudeModel({ used: (name, tokens) => void (spent += costOf(name, tokens)) });
  if (!model) throw new Error("CONCIERGE_API_KEY is not set");
  const { report, all: graded } = await measure({ model, name: modelName(), today: new Date().toISOString().slice(0, 10), tell: (x, n) => console.log(`${n}/${all}`, x.right && !x.invented.length && !x.leaked.length ? "ok " : "NOT", x.q.slice(0, 90), ...x.invented, ...x.leaked) });
  if (graded.filter((x) => x.by === "ai").length < all / 2) throw new Error("The service answered too few of the questions, so nothing is kept");
  writeFileSync(new URL("../../concierge/quality/report.json", import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`${report.right} of ${report.questions} right, ${report.invented} invented, ${report.leaked} leaked, first word after ${report.firstWord} ms, ${spent.toFixed(1)} kr`);
  if (!passes(report)) process.exitCode = 1;
}
