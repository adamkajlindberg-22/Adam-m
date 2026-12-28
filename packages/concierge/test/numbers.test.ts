import { describe, expect, it } from "vitest";
import { amountsIn, figuresIn, unknownFigures } from "../src/numbers";

const values = (t: string) => figuresIn(t).map((f) => f.value);
describe("figures in a text", () => {
  it.each([
    ["Avgiften är 7 303 kr", [7303]],
    ["Avgiften är 7\u00a0303\u00a0kr, 2,86 procent", [7303, 2.86]],
    ["SEK 2,995,000 and 3.5%", [2_995_000, 3.5]],
    ["3 miljoner, 3,2 mkr och 500 tkr", [3e6, 3.2e6, 5e5]],
    ["två miljoner och tolv procent, men två rum", [12, 2e6]],
    ["Se [1] och [2].", []],
    ["K2 och A4 är inga tal", []],
    ["1 april 2026", [1, 2026]],
  ])("%s", (text, want) => expect(values(text).sort((a, b) => a - b)).toEqual([...want].sort((a, b) => a - b)));
  it("knows a figure that is rounded, and not one that is made up", () => {
    const known = figuresIn("Skulden är 12 599 kr. Priset är 2 995 000 kr. Räntan är 2,86.");
    const left = (t: string) => unknownFigures(t, known).map((f) => f.value);
    expect(left("ungefär 12 600 kr, 3 miljoner kronor och 2,9 procent")).toEqual([3e6]);
    expect(left("12 599 kr och 2,86")).toEqual([]);
    expect(left("nästan 13 000 kr")).toEqual([]);
    expect(left("14 000 kr och 5 procent")).toEqual([14_000, 5]);
  });
  it("takes a street number or a percentage for no proof of a sum", () => {
    const known = figuresIn("Hamngatan 1, våning 3. Räntan är 5 procent. Räntekänslighet 15,2");
    expect(unknownFigures("Det kostar 1 krona, 3 kr och 5 kronor", known)).toHaveLength(3);
    expect(unknownFigures("Hamngatan 1 ligger på våning 3. 15,2 procent, 5 %", known)).toEqual([]);
  });
  it("reads amounts someone types", () => expect(amountsIn("Jag har 500 000 och tänker låna 2,5 miljoner till 3,1 %").map((f) => f.value)).toEqual([500_000, 2_500_000]));
});
