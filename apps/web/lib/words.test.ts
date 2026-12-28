import { texts } from "@ljuset/i18n";
import { expect, it } from "vitest";
import { localize, routesFor } from "./routes";

const strings = (v: unknown): string[] => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : []);

it("has no Swedish left in the English texts", () => {
  const swedish = strings(texts("en").say).filter((s) => /\b(och|att|för|inte|bostad|visning)\b/i.test(s));
  expect(swedish).toEqual([]);
});

it("writes numbers as each language does", () => {
  expect(texts("sv").format.money(2995000).replace(/\s/g, " ")).toBe("2 995 000 kr");
  expect(texts("en").format.money(2995000).replace(/\s/g, " ")).toBe("SEK 2,995,000");
  const noon = new Date("2026-06-06T10:00:00Z");
  expect([texts("sv").format.time(noon), texts("en").format.time(noon)]).toEqual(["12.00", "12:00"]);
});

it("keeps the short addresses for Swedish", () => {
  expect([localize("sv", "/"), localize("en", "/"), routesFor("en").home("x"), routesFor("sv").home("x")]).toEqual(["/", "/en", "/en/bostader/x", "/bostader/x"]);
});
