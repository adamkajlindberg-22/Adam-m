import { describe, expect, it } from "vitest";
import { asHtml, samplePage } from "../src/fixtures/maklarringen-page";
import { parseAgent, parseListing, readPageData, SourceFormatError, toStatus, wallClockToInstant } from "../src/listings/maklarringen";
import { sentenceCase, splitSalesText } from "../src/listings/text";

const parse = (over = {}) => parseListing(readPageData(asHtml(samplePage(over))), "https://example.org/x");

describe("listing import", () => {
  it("reads facts and tidies the source's capitals", () => {
    const l = parse();
    expect(l).toMatchObject({
      id: "OBJ_TEST_1",
      slug: "testgatan-1a",
      address: "Testgatan 1A",
      area: "Provby centrum",
      status: "bidding",
      price: 1_000_000,
      floor: 2,
      floors: 3,
      elevator: false,
      balcony: true,
      bedrooms: "1",
      builtYear: 1958,
      energyUse: 76,
      energyUseKind: "primary",
      energyDeclaredAt: "2025-04-04",
    });
  });

  it("leaves out what the source does not give", () => {
    const l = parse({ Price: 0, LivingSpace: null });
    expect("price" in l).toBe(false);
    expect("livingArea" in l).toBe(false);
    expect("patio" in l).toBe(false);
    expect("parking" in l.association!).toBe(false);
  });

  it("splits sales text into points and paragraphs and drops the contact line", () => {
    const l = parse();
    expect(l.highlights).toEqual(["Första punkten", "Andra punkten som fortsätter"]);
    expect(l.description).toEqual(["Första stycket.", "Andra stycket."]);
  });

  it("never imports the board's private address", () => {
    expect(JSON.stringify(parse())).not.toContain("styrelsen@");
    expect(parse().association).toMatchObject({ name: "Brf Testet", taxStatus: "non-genuine", homes: 12 });
  });

  it("orders pictures, finds the floor plan and skips hidden pictures", () => {
    expect(parse().media.map((m) => [m.id, m.kind])).toEqual([
      ["M1", "photo"],
      ["M2", "floorplan"],
    ]);
  });

  it("reads viewing times as Stockholm time, summer and winter", () => {
    expect(wallClockToInstant("2026-08-13T18:00:00.000Z")).toBe("2026-08-13T16:00:00.000Z");
    expect(wallClockToInstant("2027-01-10T13:00:00.000Z")).toBe("2027-01-10T12:00:00.000Z");
    const [first, second, byAppointment, ...rest] = parse().viewings;
    expect(first!.start).toBe("2026-08-13T16:00:00.000Z");
    expect(second!.bookable).toBe(false);
    expect(byAppointment).toEqual({ id: "V3", note: "Kontakta mäklare", bookable: false });
    expect(rest).toEqual([]);
  });

  it("names and encodes documents", () => {
    expect(parse().documents[0]).toMatchObject({ kind: "annual-report", name: "Årsredovisning 2024", access: "public" });
    expect(parse().documents[0]!.url).toBe("https://example.org/docs/%C3%85rs%20redovisning.pdf?sig=a");
  });

  it("maps status codes", () => {
    expect([toStatus("2", false), toStatus("3", false), toStatus("3", true), toStatus("4", false), toStatus("99", false)]).toEqual([
      "coming",
      "for-sale",
      "bidding",
      "sold",
      "withdrawn",
    ]);
    expect(parse({ internetSettings: { bidSetting: "DontShowBidding" } }).status).toBe("for-sale");
  });

  it("stops instead of guessing when the page is not what we expect", () => {
    expect(() => readPageData("<html></html>")).toThrow(SourceFormatError);
    expect(() => parse({ VitecId: null })).toThrow(SourceFormatError);
    expect(() => parse({ HideAddress: true })).toThrow(/hidden/);
  });
});

describe("agent import", () => {
  const page = { _id: "HAN1", BrokerName: "Test Testsson", Title: "Reg Fastighetsmäklare", BrokerAbout: "Ett.\n\nTvå.", ObjectsCount: 1, Objects: [{ _id: "O1", slug: { current: "a" } }] };
  it("reads the profile", () => {
    const { agent, listingSlugs } = parseAgent(page);
    expect(agent).toMatchObject({ title: "Registrerad fastighetsmäklare", about: ["Ett.", "Två."] });
    expect(listingSlugs).toEqual([{ id: "O1", slug: "a" }]);
  });
  it("refuses a short list, so homes are not hidden by mistake", () => {
    expect(() => parseAgent({ ...page, ObjectsCount: 3 })).toThrow(/3 listings but carries 1/);
  });
});

describe("text", () => {
  it("only changes text written in capitals", () => {
    expect(sentenceCase("SKVALTAGATAN 5B")).toBe("Skvaltagatan 5B");
    expect(sentenceCase("ÅKERSBERGA")).toBe("Åkersberga");
    expect(sentenceCase("Täljöhalvön")).toBe("Täljöhalvön");
  });
  it("handles text without points", () => {
    expect(splitSalesText("Bara text.")).toEqual({ highlights: [], description: ["Bara text."] });
  });
});
