import { describe, expect, it } from "vitest";
import { samplePage } from "../src/fixtures/maklarringen-page";
import { applyCommand, buildPortal, editFact, emptyLibrary, englishOf, InputError, OWN, readCommand, records, reconcile, tasksOf, translatePortal, type Library, type ListingOverride, type StudioCommand } from "../src/index";
import { parseListing } from "../src/listings/maklarringen";
import type { Entrance } from "../src/listings/overrides/index";

const entrance = { lights: {}, threshold: { listing: "gone" }, rooms: [] } as unknown as Entrance;
const listing = (over = {}) => parseListing(samplePage(over), "https://example.org/x");
const picture = (path: string) => ({ path, widths: [960], width: 3, height: 2, blur: "" });
const sync = (library: Library, at: string, listings = [listing()]): Library => ({
  ...library,
  stores: [reconcile(library.stores.find((s) => s.source === "test"), { source: "test", fetchedAt: at, agent: { id: "A", name: "Test", about: ["Källans ord"] }, listings }).store, ...library.stores.filter((s) => s.source !== "test")],
  media: { M1: picture("1"), M2: picture("2"), M9: picture("9"), P1: picture("p1"), agent: picture("a"), ...library.media },
});
const start = sync(emptyLibrary(), "2026-01-01");
const edited = (edit: Partial<ListingOverride>, library = start): Library => ({ ...library, edits: [{ id: "OBJ_TEST_1", ...edit }] });
const own = (extra: Partial<Extract<StudioCommand, { do: "own" }>> = {}): StudioCommand => ({ do: "own", id: "EGEN-1", facts: { address: "Sjövägen 3", price: 5_000_000 }, edit: { id: "EGEN-1", pictures: [{ id: "P1", sourceUrl: "", order: 1, kind: "photo" }] }, ...extra });
const shown = (l: Library) => buildPortal(l, entrance).homes.map((h) => h.address);

describe("Adam's layer", () => {
  it("stays when the source changes, and lets every other change through", () => {
    const mine = edited(editFact(listing(), { id: "OBJ_TEST_1" }, "headline", "Adams rubrik"));
    const next = sync(mine, "2026-01-02", [listing({ Price: 900_000 })]);
    expect(buildPortal(next, entrance).homes[0]).toMatchObject({ headline: "Adams rubrik", price: 900_000 });
    expect(tasksOf(next)).toEqual([]);
  });
  it("tells him when the source has changed the very thing he wrote over", () => {
    const mine = edited(editFact(listing(), { id: "OBJ_TEST_1" }, "price", 1_200_000));
    const next = sync(mine, "2026-01-02", [listing({ Price: 900_000 })]);
    expect(buildPortal(next, entrance).homes[0]!.price).toBe(1_200_000);
    expect(tasksOf(next)).toEqual([{ kind: "changed", id: "OBJ_TEST_1", field: "price", own: 1_200_000, was: 1_000_000, now: 900_000 }]);
  });
  it("goes back to the source's words when his own are taken away, or say the same", () => {
    const l = listing();
    const mine = editFact(l, { id: l.id }, "headline", "Adams rubrik");
    expect(editFact(l, mine, "headline", undefined)).toEqual({ id: l.id });
    expect(editFact(l, mine, "headline", l.headline)).toEqual({ id: l.id });
  });
  it("reaches into the association without losing the rest of it", () => {
    const l = listing();
    const [home] = buildPortal(edited(editFact(l, { id: l.id }, "association.homes", 14)), entrance).homes;
    expect(home!.association).toMatchObject({ name: "Brf Testet", homes: 14 });
  });
});

describe("held facts", () => {
  const reason = { sv: "Per månad?", en: "Per month?" };
  const held = { hidden: [{ field: "operatingCost" as const, also: ["operatingCostParts" as const], reason }] };
  it("are off the page and on Adam's list until he has answered", () => {
    const l = edited(held);
    expect("operatingCost" in buildPortal(l, entrance).homes[0]!).toBe(false);
    expect(tasksOf(l)).toEqual([{ kind: "held", id: "OBJ_TEST_1", field: "operatingCost", value: 6000, reason }]);
  });
  it("show his own value once he writes one, and still not the parts of the old sum", () => {
    const l = edited({ ...editFact(listing(), { id: "OBJ_TEST_1", ...held }, "operatingCost", 72_000) });
    const [home] = buildPortal(l, entrance).homes;
    expect(home!.operatingCost).toBe(72_000);
    expect("operatingCostParts" in home!).toBe(false);
    expect(tasksOf(l)).toEqual([]);
  });
});

describe("a home the source stops listing", () => {
  const gone = sync(start, "2026-01-02", []);
  it("is hidden, kept and put on Adam's list", () => {
    expect(shown(gone)).toEqual([]);
    expect(records(gone)[0]).toMatchObject({ state: "missing" });
    expect(tasksOf(gone)).toEqual([{ kind: "missing", id: "OBJ_TEST_1", since: "2026-01-02" }]);
  });
  it("shows as sold only when Adam says so, and only for this time", () => {
    const sold = edited({ afterSource: { as: "sold", since: "2026-01-02" } }, gone);
    expect(buildPortal(sold, entrance).homes[0]!.status).toBe("sold");
    const again = sync(sync(sold, "2026-01-03"), "2026-01-04", []);
    expect(tasksOf(again)).toMatchObject([{ kind: "missing", since: "2026-01-04" }]);
    expect(shown(again)).toEqual([]);
  });
});

describe("new pictures at the source", () => {
  const rooms = [{ id: "hall", label: "Hall", media: ["M1"] }];
  it("are shown at once in a room of their own, and Adam is asked to place them", () => {
    const more = { _key: "M9", Url: "https://example.org/9", OrderNumber: 9 };
    const l = sync(edited({ rooms }), "2026-01-02", [listing({ Images: [...(samplePage().Images as object[]), more] })]);
    expect(buildPortal(l, entrance).homes[0]!.walk.map((r) => [r.label, r.pictures.map((p) => p.id)])).toEqual([["Hall", ["M1"]], ["Fler bilder", ["M9"]]]);
    expect(tasksOf(l)).toEqual([{ kind: "pictures", id: "OBJ_TEST_1", count: 1 }]);
  });
});

describe("a home of Adam's own", () => {
  const made = applyCommand(start, own(), "2026-01-05");
  it("starts as a draft that no visitor sees", () => {
    expect(shown(made)).toEqual(["Testgatan 1A"]);
    expect(records(made).find((r) => r.source === OWN)).toMatchObject({ state: "draft", home: { slug: "sjovagen-3", price: 5_000_000, portalOnly: true } });
  });
  it("is only opened once the seller has said yes", () => {
    const open = (sellerApprovedAt?: string) => own({ edit: { ...(own() as { edit: ListingOverride }).edit, visibility: "open", sellerApprovedAt } });
    expect(() => applyCommand(made, open(), "2026-01-05")).toThrow(InputError);
    expect(shown(applyCommand(made, open("2026-01-04"), "2026-01-05"))).toEqual(["Testgatan 1A", "Sjövägen 3"]);
  });
  it("survives every import untouched", () => {
    const next = sync(made, "2026-02-01", []);
    expect(records(next).find((r) => r.source === OWN)!.stored.missingSince).toBeUndefined();
  });
  it("keeps its address on the web when the street changes, and never takes another home's", () => {
    const moved = applyCommand(made, own({ facts: { address: "Sjövägen 5" } }), "2026-01-06");
    expect(records(moved).find((r) => r.source === OWN)!.home.slug).toBe("sjovagen-3");
    const twin = applyCommand(made, own({ id: "EGEN-2", edit: { id: "EGEN-2" } }), "2026-01-06");
    expect(records(twin).filter((r) => r.source === OWN).map((r) => r.home.slug)).toEqual(["sjovagen-3", "sjovagen-3-2"]);
  });
  it("is reported when the same address turns up at the source", () => {
    const l = applyCommand(start, own({ facts: { address: "Testgatan 1a", city: "Provstad" } }), "2026-01-05");
    expect(tasksOf(l)).toEqual([{ kind: "twin", id: "EGEN-1", twin: "OBJ_TEST_1" }]);
  });
  it("can never take over an imported home", () => {
    expect(() => applyCommand(start, own({ id: "OBJ_TEST_1", edit: { id: "OBJ_TEST_1" } }), "2026-01-05")).toThrow(InputError);
  });
});

describe("the profile", () => {
  it("wears Adam's words over the source's, and shows a client's only with a yes", () => {
    const quotes = [
      { id: "1", text: "Lugnt och tydligt", english: "Calm and clear", author: "Prov", consentAt: "2026-01-01" },
      { id: "2", text: "Inte tillfrågad", author: "Prov" },
    ];
    const l = applyCommand(start, { do: "profile", profile: { set: { about: ["Adams ord"] }, quotes } }, "2026-01-05");
    const portal = buildPortal(l, entrance);
    expect(portal.agent).toMatchObject({ name: "Test", about: ["Adams ord"], quotes: [{ text: "Lugnt och tydligt" }] });
    expect(JSON.stringify(portal)).not.toContain("Inte tillfrågad");
    expect(translatePortal(portal, englishOf(l, {})).agent!.quotes[0]).toMatchObject({ text: "Calm and clear", author: "Prov" });
  });
});

describe("readCommand", () => {
  const edit = { id: "OBJ_TEST_1" };
  const refuses = (body: unknown, path: string) => expect(() => readCommand(body)).toThrow(path);
  it("lets a normal edit through unchanged", () => {
    const body = { do: "edit", edit: { ...edit, set: { headline: "Ny", price: 1, elevator: false }, base: { headline: null }, rooms: [{ id: "a", label: "A", media: ["M1"] }], visibility: "hidden" } };
    expect(readCommand(structuredClone(body))).toEqual(body);
  });
  it("stops what it does not know, and names it", () => {
    refuses(null, "body");
    refuses({ do: "delete" }, "do");
    refuses({ do: "picture", id: "x", picture: { path: "../../etc" } }, "do");
    refuses({ do: "edit", edit: { ...edit, __proto__x: 1 } }, "edit.__proto__x");
    refuses({ do: "edit", edit: { ...edit, set: { price: "1" } } }, "edit.set.price");
    refuses({ do: "edit", edit: { ...edit, set: { status: "gone" } } }, "edit.set.status");
    refuses({ do: "edit", edit: { ...edit, set: { address: "Annan gata 1" } } }, "edit.set.address");
    refuses({ do: "edit", edit: { id: "../x" } }, "edit.id");
    refuses({ do: "own", id: "E", facts: { constructor: 1 }, edit: { id: "E" } }, "facts.constructor");
  });
});

describe("facts that stand inside others", () => {
  const home = { ...listing(), association: { name: "Brf Test", about: "Om" }, areaTexts: [{ kind: "about" as const, text: "Källan" }], highlights: ["En punkt"] };
  const one = (edit: Partial<ListingOverride>) => records(edited(edit, sync(emptyLibrary(), "2026-01-01", [home])))[0]!.home;

  it("are changed one at a time", () => {
    const { association, areaTexts } = one({ set: { "association.about": "Mitt", "areaTexts.about": "Min text", "areaTexts.service": "Butiker" } });
    expect(association).toEqual({ name: "Brf Test", about: "Mitt" });
    expect(areaTexts).toEqual([{ kind: "about", text: "Min text" }, { kind: "service", text: "Butiker" }]);
  });
  it("are hidden without taking the rest along, and lists stay lists", () => {
    const reason = { sv: "", en: "" };
    const h = one({ hidden: [{ field: "association.about", reason }, { field: "areaTexts.about", reason }, { field: "highlights", reason }] });
    expect([h.association, h.areaTexts, h.highlights]).toEqual([{ name: "Brf Test" }, [], []]);
  });
});
