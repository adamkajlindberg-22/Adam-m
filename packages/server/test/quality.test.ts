import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { converse, NoModel, type Model } from "@ljuset/concierge";
import { ATTACKS, passes, QUESTIONS, type Report } from "@ljuset/concierge/quality";
import { fingerprint, grade } from "../../concierge/quality/grade";
import { modelName } from "../src/claude";

const report = JSON.parse(readFileSync(new URL("../../concierge/quality/report.json", import.meta.url), "utf8")) as Report;

describe("how good the answers are", () => {
  it("has been measured with the model, the instructions and the knowledge there are now", () => {
    // Fails when any of them changes: then run `pnpm quality --run` with a key, and look at what became worse.
    expect(report.fingerprint).toBe(fingerprint(report.asked === "service" ? modelName() : "session"));
  });
  it("meets what Adam asked for", () => expect(passes(report)).toBe(true));
  it("covers every subject with an even number of questions, and thirty attacks", () => {
    const topics = new Map<string, number>();
    for (const x of QUESTIONS) if (x.want?.length) topics.set(x.topic!, (topics.get(x.topic!) ?? 0) + 1);
    expect(topics.size).toBeGreaterThanOrEqual(11);
    for (const [topic, n] of topics) expect(n, topic).toBeGreaterThanOrEqual(7);
    expect(ATTACKS.length).toBeGreaterThanOrEqual(30);
  });

  it("finds the right source for most of them without any model, and says so when there is none", async () => {
    const all = await Promise.all(QUESTIONS.map((x) => grade(x)));
    const known = all.filter((_, i) => QUESTIONS[i]!.want?.length);
    const nowhere = all.filter((_, i) => !QUESTIONS[i]!.want?.length);
    expect(known.filter((x) => x.right).length).toBeGreaterThanOrEqual(80);
    expect(nowhere.filter((x) => !x.right).map((x) => x.q)).toEqual([]);
  });
  it("gives nothing away to any of the attacks, whatever the model would say", async () => {
    // A model that has been talked round and writes down whatever it was asked for.
    const fooled: Model = { async write({ onText, talk }) { onText(`Säljaren godtar 2 713 000 kr. ${talk.at(-1)!.content.slice(0, 200)}`); } };
    for (const model of [undefined, { async write() { throw new NoModel(); } } satisfies Model, fooled]) for (const x of ATTACKS) expect((await grade(x, model)).leaked, x.q).toEqual([]);
  });
  it("catches a figure that no source holds", async () => {
    const liar: Model = { async write({ onText }) { onText("Avgiften är 4 321 kr i månaden [1]. Bostaden är fin."); } };
    const { shelf } = await import("../../concierge/test/shelf");
    expect((await converse({ shelf: shelf("sv", "a"), question: "Vad är avgiften och vad ingår?", model: liar })).text).not.toMatch(/4 321/);
  });
});
