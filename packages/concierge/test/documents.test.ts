import { describe, expect, it } from "vitest";
import type { DocumentPage } from "@ljuset/domain";
import { converse } from "../src/index";
import { shelf } from "./shelf";

/** What the association's own papers look like once a scanner has been at them. */
const reading = (pages: DocumentPage[]) => ({ ...shelf("sv", "c"), pagesOf: async (d: { id: string }) => (d.id === "C-stadgar" ? pages : []) });
const long = "Årsavgiften fastställs av styrelsen och betalas i förskott varje månad. ".repeat(4);
const says = async (question: string, pages: DocumentPage[]) => (await converse({ question, shelf: reading(pages) })).text;

describe("reading in an association's papers", () => {
  it("follows a heading over to the next page", async () => {
    const text = await says("Får man hyra ut i andra hand?", [
      { page: 4, text: `§ 15 Avgifter\n${long}\n\n§ 16 Andrahandsuthyrning`, scanned: true },
      { page: 5, text: "2018110900791\n\nEnstaka tillfällen (studier, semester etc.) medges med styrelsens godkännande.\n\n§ 17 Upplösning", scanned: true },
    ]);
    expect(text).toMatch(/sidan 5, står det: ”§ 16 Andrahandsuthyrning Enstaka tillfällen \(studier, semester etc\.\) medges med styrelsens godkännande/);
    expect(text).not.toContain("2018110900791");
  });
  it("tells the right to sublet from what it costs", async () => {
    const pages = [
      { page: 2, text: `9 § Avgift för andrahandsupplåtelse får per år uppgå till 10 26 av prisbasbeloppet.\n${long}`, scanned: true },
      { page: 6, text: `12 § En bostadsrättshavare får upplåta sin lägenhet i andra hand om styrelsen ger sitt samtycke.\n${long}`, scanned: true },
    ];
    expect(await says("Får man hyra ut i andra hand?", pages)).toMatch(/sidan 6.*samtycke/);
    // The scanner read the percent sign as 26.
    expect(await says("Vad kostar det att hyra ut i andra hand?", pages)).toMatch(/sidan 2.*10 % av prisbasbeloppet/);
  });
  it("would rather quote nothing than a passage about something else", async () => {
    const text = await says("Får man hyra ut i andra hand?", [{ page: 3, text: `10 § Upplåtelseavgift kan tas ut när bostadsrätten upplåts första gången.\n${long}` }]);
    expect(text).not.toContain("Upplåtelseavgift");
    expect(text).toContain("styrelsens samtycke");
  });
});
