import { describe, expect, it } from "vitest";
import { samplePage } from "../src/fixtures/maklarringen-page";
import { parseListing } from "../src/listings/maklarringen";
import { emptyLibrary, forPublicFeed, openHomes, present, type ListingOverride } from "../src/index";
import { reconcile, type Store } from "../src/listings/reconcile";
import type { SourceSnapshot } from "../src/listings/source";
import { upcomingViewings } from "../src/listings/viewings";

const listing = (over = {}) => parseListing(samplePage(over), "https://example.org/x");
const snap = (fetchedAt: string, listings = [listing()]): SourceSnapshot => ({ source: "test", fetchedAt, agent: { id: "A", name: "Test", about: [] }, listings });

const presentStore = (store: Store, edits: ListingOverride[]) => openHomes({ ...emptyLibrary(), stores: [store], edits });

describe("reconcile", () => {
  it("reports new, unchanged and changed listings", () => {
    const first = reconcile(undefined, snap("2026-01-01"));
    expect(first.report.added).toEqual(["OBJ_TEST_1"]);
    expect(reconcile(first.store, snap("2026-01-02")).report).toMatchObject({ unchanged: 1, changed: [], added: [] });
    const changed = reconcile(first.store, snap("2026-01-02", [listing({ Price: 1_100_000 })]));
    expect(changed.report.changed).toEqual([{ id: "OBJ_TEST_1", fields: ["price"] }]);
    expect(changed.store.listings[0]).toMatchObject({ firstSeen: "2026-01-01", lastSeen: "2026-01-02" });
  });

  it("hides and flags a listing that disappears, keeps its data, and brings it back", () => {
    const first = reconcile(undefined, snap("2026-01-01")).store;
    const gone = reconcile(first, snap("2026-01-02", []));
    expect(gone.report.missing).toEqual(["OBJ_TEST_1"]);
    expect(gone.store.listings[0]!.listing.address).toBe("Testgatan 1A");
    expect(presentStore(gone.store, [])).toEqual([]);
    const still = reconcile(gone.store, snap("2026-01-03", []));
    expect(still.report.missing).toEqual([]);
    expect(still.store.listings[0]!.missingSince).toBe("2026-01-02");
    const back = reconcile(still.store, snap("2026-01-04"));
    expect(back.report.returned).toEqual(["OBJ_TEST_1"]);
    expect(presentStore(back.store, [])).toHaveLength(1);
  });

  it("keeps Adam's own text when the source changes", () => {
    const override = { id: "OBJ_TEST_1", set: { headline: "Adams rubrik" } };
    const first = reconcile(undefined, snap("2026-01-01")).store;
    const next = reconcile(first, snap("2026-01-02", [listing({ Price: 900_000 })])).store;
    expect(presentStore(next, [override])[0]).toMatchObject({ headline: "Adams rubrik", price: 900_000 });
  });

  it("takes a doubtful value off the page without touching the import", () => {
    const l = listing();
    const shown = present(l, { id: l.id, hidden: [{ field: "operatingCost", reason: { sv: "Fråga", en: "Ask" } }] });
    expect("operatingCost" in shown).toBe(false);
    expect(l.operatingCost).toBe(6000);
  });

  it("drops pictures the source has removed from the walk", () => {
    const shown = present(listing(), {
      id: "x",
      hero: "GONE",
      rooms: [
        { id: "a", label: "A", media: ["M1", "GONE"] },
        { id: "b", label: "B", media: ["GONE"] },
      ],
    });
    expect(shown.walk).toEqual([{ id: "a", label: "A", media: ["M1"] }]);
    expect(shown.hero).toBe("M1");
  });

  it("never lets a portal-only home into a public feed", () => {
    const open = present(listing());
    const secret = present(listing(), { id: "x" }, true);
    expect(forPublicFeed([open, secret])).toEqual([open]);
  });
});

describe("viewings", () => {
  it("keeps only what is still ahead, soonest first", () => {
    const ids = (now: string) => upcomingViewings(listing(), new Date(now)).map((v) => v.id);
    expect(ids("2026-08-13T16:10:00Z")).toEqual(["V1", "V2"]);
    expect(ids("2026-12-27T12:00:00Z")).toEqual(["V2"]);
    expect(ids("2027-02-01T12:00:00Z")).toEqual([]);
  });
});
