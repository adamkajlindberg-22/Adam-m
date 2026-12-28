import { describe, expect, it } from "vitest";
import { buildPortal as build, emptyLibrary, summarize } from "../src/index";
import type { Entrance } from "../src/listings/overrides/index";
import type { Listing, ListingOverride } from "../src/index";
import type { Store } from "../src/listings/reconcile";

const listing = (id: string, extra: Partial<Listing> = {}): Listing => ({
  id,
  slug: id,
  sourceUrl: "https://example.test",
  status: "coming",
  address: `Provgatan ${id}`,
  highlights: [],
  description: [],
  areaTexts: [],
  media: ["a", "b"].map((m, order) => ({ id: id + m, sourceUrl: "", order, kind: "photo" as const })),
  documents: [],
  viewings: [],
  rooms: 3,
  ...extra,
});
const store = (...all: Listing[]): Store => ({
  source: "test",
  syncedAt: "2026-12-27T00:00:00Z",
  agent: { id: "x", name: "Test", about: [] } as unknown as Store["agent"],
  listings: all.map((l) => ({ listing: l, firstSeen: "", lastSeen: "" })),
});
const picture = (path: string) => ({ path, widths: [960], width: 3, height: 2, blur: "" });
const media = Object.fromEntries(["1a", "1b", "2a", "2b"].map((id) => [id, picture(id)]));
const entrance = { lights: {}, threshold: { listing: "gone" }, rooms: [] } as unknown as Entrance;
const buildPortal = (stored: Store | undefined, pictures: typeof media, edits: ListingOverride[], e: Entrance) =>
  build({ ...emptyLibrary(), stores: stored ? [stored] : [], media: pictures, edits }, e);
const heroes: ListingOverride[] = [{ id: "1", hero: "1a" }, { id: "2", hero: "2b" }];

describe("buildPortal", () => {
  it("is empty without an import, and never made up", () => {
    expect(buildPortal(undefined, {}, [], entrance)).toEqual({ homes: [] });
  });
  it("puts what is for sale first and keeps the number of rooms apart from the rooms themselves", () => {
    const { homes } = buildPortal(store(listing("1"), listing("2", { status: "bidding" })), media, heroes, entrance);
    expect(homes.map((h) => h.id)).toEqual(["2", "1"]);
    expect(homes[0]!.roomCount).toBe(3);
    expect(homes[0]!.walk[0]!.pictures).toHaveLength(2);
  });
  it("only shows pictures we hold a copy of", () => {
    const { homes } = buildPortal(store(listing("1")), { "1a": media["1a"]! }, heroes, entrance);
    expect(homes[0]!.walk.flatMap((r) => r.pictures).map((p) => p.id)).toEqual(["1a"]);
  });
  it("opens the entrance only when all its homes are there", () => {
    expect(buildPortal(store(listing("1")), media, heroes, entrance).entrance).toBeUndefined();
  });
  it("says nothing in the summary about what the source left out", () => {
    const { homes } = buildPortal(store(listing("1")), media, heroes, entrance);
    expect(summarize(homes[0]!).price).toBeUndefined();
  });
});
