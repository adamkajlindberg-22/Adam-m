import { describe, expect, it } from "vitest";
import { converse } from "../src/index";
import { shelf } from "./shelf";

const ask = async (question: string, on?: "a" | "b" | "c", locale: "sv" | "en" = "sv") => (await converse({ shelf: shelf(locale, on), question })).text;

/** Each of these was once read as something else. */
describe("what a question is about", () => {
  it("does not take a salary for a price", async () => expect(await ask("Jag tjänar 38 tusen i månaden och behöver låna 2,9 miljoner, blir det extra amortering för det?")).not.toMatch(/priset 38/));
  it("reads at least four rooms as a wish and not as the smallest", async () => expect(await ask("Vi är fem, så under fyra rum är ingen idé. Vad har ni inne?")).toMatch(/2 bostäder med minst 4 rum/));
  it("takes a loan that is a share of what the home is worth for a loan and not for a valuation", async () => expect(await ask("Vi ska låna 2,5 miljoner och det blir 78 % av vad den är värd, hur mycket måste vi amortera?")).not.toMatch(/värderar inte/));
  it("says how far the savings reach", async () => expect((await ask("Jag har 350 000 på sparkontot, hur dyr lägenhet kan jag köpa?")).replace(/\s/g, " ")).toMatch(/högst 3 500 000 kr/));
  it("counts a sale where only the first sum says millions", async () => expect((await ask("Köpte för 2,1 miljoner och får nog 3,4 för den nu, vad blir skatten?")).replace(/\s/g, " ")).toMatch(/1 300 000 kr.*286 000 kr/));
  it("gives both places' reported crime with year and puts neither first for having less", async () => {
    const text = await ask("Var anmäls minst brott, Vaxholm eller Österåker?");
    expect(text).toMatch(/rangordnar inte/);
    expect(text).toMatch(/Vaxholm \d{4} var/);
    expect(text).toMatch(/Österåker \d{4} var/);
    const other = await ask("Var anmäls mest brott, Vaxholm eller Österåker?");
    expect(other.slice(other.indexOf("Anmälda"))).toBe(text.slice(text.indexOf("Anmälda")));
  });
  it("does not answer what a removal firm costs with what homes cost", async () => expect(await ask("Vad kostar en flyttfirma från Solna till Åkersberga?")).toMatch(/ingen källa|kanske inte på din fråga/));
  it("does not answer a queue for preschool with a jogging track", async () => expect(await ask("Hur lång är kön till förskola i Täby?", "b")).not.toMatch(/motionsspår/));
});
