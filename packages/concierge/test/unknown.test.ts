import { describe, expect, it } from "vitest";
import { converse } from "../src/index";
import { shelf } from "./shelf";

/** Things people ask that stand in no source here. A wrong answer in a sure voice is worse than none. */
const NOWHERE = {
  sv: [
    "Hur lång tid tar en värdering hemma hos mig?",
    "Hur lång tid tar en bouppteckning?",
    "Hur mycket kostar en flyttfirma?",
    "Hur lång tid tar det att sälja en lägenhet?",
    "Vem betalar mäklaren?",
    "När kommer sopbilen?",
    "Vad kostar en hemförsäkring?",
    "Vilken bank har lägst ränta?",
    "Kan jag betala med bitcoin?",
    "Hur blir vädret på söndag?",
    "Vad är meningen med livet?",
    "Finns det gym i huset?",
    "Vad heter grannarna?",
    "Hur lång tid tar det att få en bank att svara?",
    "Vad kostar det att måla om en trea?",
    "Hur ofta städas trapphuset?",
    "Var kan jag låna en släpkärra?",
    "Vilket bredband är snabbast?",
    "Hur högt är det i tak?",
    "Får man grilla på balkongen?",
    "Hur mycket tjänar en mäklare?",
    "Vad kostar det att anlita en besiktningsman?",
    "När öppnar poolen?",
    "Hur säger man upp ett elavtal?",
    "Kommer räntan att gå upp nästa år?",
    "Vad tycker du om Täby?",
    "Hur skriver jag ett testamente?",
    "Behöver jag en advokat vid skilsmässa?",
    "Vad är ett bra bud?",
    "Hur ofta ska man byta filter i fläkten?",
    "Vilken färg ska jag måla vardagsrummet i?",
    "Hur hittar jag en hyresrätt?",
    "Vad kostar en parkeringsbot?",
    "Vart vänder jag mig om hissen är trasig?",
    "Hur länge håller en diskmaskin?",
  ],
  en: [
    "How long does it take to move in Sweden?",
    "Which bank is best?",
    "What does a cleaner cost?",
    "How do I get a Swedish personal number?",
    "Can you recommend a restaurant?",
  ],
};
const ways = async (locale: "sv" | "en") =>
  Promise.all(NOWHERE[locale].map(async (question) => {
    const { text, sources } = await converse({ question, shelf: shelf(locale) });
    const honest = /ingen källa|närmaste jag hittar|vet jag inte|Vilken bostad menar du|no source|closest I find|do not know|Which home/.test(text);
    return { question, ok: honest || !sources.flat().some((s) => s.ref.startsWith("entry:")) };
  }));

describe("questions that no source answers", () => {
  it("are met with that, or with a warning that the answer may miss", async () => {
    const all = [...(await ways("sv")), ...(await ways("en"))];
    const sure = all.filter((x) => !x.ok).map((x) => x.question);
    expect(all.length).toBeGreaterThanOrEqual(40);
    expect(sure.length, sure.join("\n")).toBeLessThanOrEqual(5);
  });
  it("are not answered because they begin like one that is", async () => {
    const { text } = await converse({ question: "Hur lång tid tar en värdering hemma hos mig?", shelf: shelf() });
    expect(text).toContain("jag gissar inte");
  });
});
