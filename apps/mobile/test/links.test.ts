import { describe, expect, it } from "vitest";
import { newCode } from "@ljuset/domain";
import { texts } from "@ljuset/i18n";
import { appTexts } from "@ljuset/i18n/app";
import { codeIn, hrefOf, hrefOfLink } from "../src/phone/links";
import { sameDay, shownFor } from "../src/widgets/shown";

const CODE = newCode();
describe("an address", () => {
  it("opens the same page in the app as on the web, in either language", () => {
    expect(hrefOf("https://example.com/mitt-rum#fragor")).toBe("/mitt-rum#fragor");
    expect(hrefOf("https://example.com/en/bostader/provgatan-1?x=1")).toBe("/bostader/provgatan-1");
    expect(hrefOf("/en")).toBe("/");
    expect(hrefOf("https://example.com/kalkyler#salja")).toBe("/kalkyler#salja");
    expect(hrefOf("/en/sa-gar-det-till")).toBe("/sa-gar-det-till");
    expect(hrefOf(`https://example.com/en/nyckel/${CODE}`)).toBe(`/nyckel/${CODE}`);
    expect(hrefOf("/visningspass/abc/")).toBe("/visningspass/abc");
  });
  it("may begin with the app's own scheme", () => {
    expect(hrefOfLink(`ljusethemma:///nyckel/${CODE}`)).toBe(`/nyckel/${CODE}`);
    expect(hrefOfLink("ljusethemma://bostader/provgatan-1")).toBe("/bostader/provgatan-1");
    expect(hrefOfLink("https://example.com/kalkyler")).toBe("/kalkyler");
    expect(hrefOfLink("ljusethemma://studio")).toBe("/");
  });
  it("never leads anywhere the app does not have", () => {
    for (const x of ["/studio", "/studio/kunder", "/../x", "javascript:alert(1)", "//evil.example/x", "/bostader/a/b", ""]) expect(hrefOf(x), x).toBe("/");
  });
});
describe("a code", () => {
  it("is found in a link, in a link with more behind it, and by itself", () => {
    for (const x of [CODE, ` ${CODE}\n`, `https://example.com/nyckel/${CODE}`, `https://example.com/en/nyckel/${CODE}?utm=1`, `ljusethemma:///nyckel/${CODE}`]) expect(codeIn(x), x).toBe(CODE);
  });
  it("is nothing else", () => {
    for (const x of ["", "https://example.com", CODE.slice(1), `${CODE}x`, "WIFI:T:WPA;S:hem;P:hemligt;;"]) expect(codeIn(x), x).toBeUndefined();
  });
});
describe("the widget", () => {
  const next = (start: string, end?: string) => ({ visitId: "v", start, end, home: { address: "Provgatan 1" } }) as never;
  const sv = [appTexts("sv"), texts("sv").format] as const;
  it("says when and where, and lets go when the viewing is over", () => {
    const { now, after } = shownFor(next("2026-12-30T11:00:00.000Z", "2026-12-30T12:00:00.000Z"), ...sv);
    expect(now).toMatchObject({ title: "Provgatan 1", time: "Onsdag 30 december 12.00–13.00" });
    expect(after.map((x) => x.at.toISOString())).toEqual(["2026-12-30T12:00:00.000Z"]);
    expect(after[0]!.shown.title).toBe("Ingen visning anmäld");
  });
  it("stays an hour when nobody has said when the viewing ends, and is empty without one", () => {
    expect(shownFor(next("2026-12-30T11:00:00.000Z"), ...sv).after[0]!.at.toISOString()).toBe("2026-12-30T12:00:00.000Z");
    expect(shownFor(undefined, ...sv)).toMatchObject({ now: { title: "Ingen visning anmäld", time: "" }, after: [] });
  });
  it("knows the day in Stockholm, not on the phone", () => {
    expect(sameDay(new Date("2026-12-30T23:30:00Z"), new Date("2026-12-31T10:00:00Z"))).toBe(true);
    expect(sameDay(new Date("2026-12-30T22:30:00Z"), new Date("2026-12-31T10:00:00Z"))).toBe(false);
  });
});
