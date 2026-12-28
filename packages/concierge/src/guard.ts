import { figuresIn, isKnown, type Figure } from "@ljuset/domain";

/**
 * Lets an answer through one sentence at a time. A sentence with a figure that stands in no source never reaches the reader,
 * whoever wrote it. `known` grows while the model looks things up.
 */
export function sentenceGuard(known: () => Figure[], sources: () => number, pass: (text: string) => void) {
  let waiting = "";
  let withheld = 0;
  let sent = "";
  const let_ = (sentence: string) => {
    const wrong = figuresIn(sentence.replace(/^\s*\d+[.)]\s/, "")).some((f) => !isKnown(f, known()));
    if (wrong) return void withheld++;
    // A mark that points at nothing says that there is a source where there is none.
    const clean = sentence.replace(/\s*\[(\d+)\]/g, (m, n: string) => (Number(n) >= 1 && Number(n) <= sources() ? m : ""));
    sent += clean;
    pass(clean);
  };
  /** A sentence ends with its mark, and the source marks that follow it belong to it. */
  const END = /[.!?:](?:[”"')\]]*)(?:\s*\[\d+\])*(?=\s+\S)|\n+/g;
  return {
    write(delta: string) {
      waiting += delta;
      let from = 0;
      for (const m of waiting.matchAll(END)) {
        const end = m.index + m[0].length;
        const next = waiting.slice(end).trimStart();
        // "3. " in a list, "kl. 9" and "ca. 50" are not ends, and a mark may still be on its way.
        if (/(?:^|\s)(?:\d+|kl|ca|t\.?ex|bl\.?a|dvs|etc|nr|approx|e\.?g|i\.?e)\.$/i.test(waiting.slice(from, end)) || /^\[\d*$/.test(next)) continue;
        let_(waiting.slice(from, end));
        from = end;
      }
      waiting = waiting.slice(from);
    },
    end() {
      if (waiting.trim()) let_(waiting);
      waiting = "";
      return { text: sent.trim(), withheld };
    },
  };
}
