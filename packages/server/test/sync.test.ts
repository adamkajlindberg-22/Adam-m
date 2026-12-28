import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { editFact, records, tasksOf, type ListingOverride, type Portal } from "@ljuset/domain";
import { maklarringenSource, openLibrary, readPortal, readPortalAs, runCommand, syncOnce, type Files } from "../src/index";
import { TestAgency, testDb, testFiles } from "./setup";

let db: Awaited<ReturnType<typeof testDb>>;
let files: Files;
const agency = new TestAgency();
const sync = () => syncOnce({ db, files, source: maklarringenSource("/profil", agency.origin), agentId: "HAN_TEST", startedBy: "hand" });
const page = (locale = "sv"): Promise<Portal> => db.as("anon", (q) => readPortal(q, locale));
const homes = async () => (await page()).homes.map((h) => h.slug);
const report = async () => { const r = await sync(); return r.status === "busy" ? r : r.run; };

beforeAll(async () => {
  await agency.open();
  db = await testDb();
});
afterAll(async () => {
  await agency.close();
  await db.close();
});
beforeEach(async () => {
  await db.reset();
  files = await testFiles();
  agency.homes.clear();
  Object.assign(agency, { down: false, brokenPictures: false, about: "Källans ord om mäklaren.", requests: [] });
  agency.put("OBJ1");
  agency.put("OBJ2", { StreetAddress: "PROVGATAN 2", slug: { current: "provgatan-2-al-obj2" } });
});

describe("reading Adam's profile", () => {
  it("fills an empty portal, with its own copies of pictures and documents", async () => {
    expect((await page()).homes).toEqual([]);
    expect(await report()).toMatchObject({ status: "ok", report: { added: ["OBJ1", "OBJ2"] } });
    const { homes: all, agent } = await page();
    expect(all.map((h) => h.slug)).toEqual(["provgatan-2", "testgatan-1a"]);
    expect(agent).toMatchObject({ name: "Test Testsson", about: ["Källans ord om mäklaren."] });
    const [home] = all;
    expect(await files.has(`media/${home!.hero.path}-960.webp`)).toBe(true);
    // The visitor's page says that there is an annual report. The report itself is for whoever has a key.
    expect(home).toMatchObject({ documents: [], locked: { documents: ["annual-report"] } });
    const [paper] = (await db.as("portal_person", (q) => readPortalAs(q, "sv"), "adam")).homes[0]!.documents;
    expect(paper).toMatchObject({ own: true, name: "Årsredovisning 2024" });
    expect(await files.has(paper!.url.replace("/dokument/", "documents/"))).toBe(true);
    expect(JSON.stringify(all)).not.toContain(agency.origin);
  });

  it("shows a change at the source and leaves Adam's own words alone", async () => {
    await sync();
    const listing = records(await openLibrary(db)).find((r) => r.stored.listing.id === "OBJ1")!.stored.listing;
    await runCommand(db, { do: "edit", edit: editFact(listing, { id: "OBJ1" }, "headline", "Adams egen rubrik") });
    agency.put("OBJ1", { Price: 1_250_000, SaleHeadline: [{ language: "sv", value: "Ny rubrik hos källan" }] });
    expect(await report()).toMatchObject({ report: { changed: [{ id: "OBJ1", fields: ["headline", "price"] }] } });
    const home = (await page()).homes.find((h) => h.id === "OBJ1")!;
    expect(home).toMatchObject({ price: 1_250_000, headline: "Adams egen rubrik" });
    expect(tasksOf(await openLibrary(db))).toEqual([{ kind: "changed", id: "OBJ1", field: "headline", own: "Adams egen rubrik", was: "Testrubrik", now: "Ny rubrik hos källan" }]);
  });

  it("keeps the portal as it was when the source is down, and says so in the log", async () => {
    await sync();
    const before = await page();
    agency.down = true;
    expect(await report()).toMatchObject({ status: "failed", error: { code: "unreachable" } });
    expect(await page()).toEqual(before);
    const picture = await files.read(`media/${before.homes[0]!.hero.path}-960.webp`);
    expect(picture!.length).toBeGreaterThan(100);
  }, 15_000);

  it("fetches a picture once and not again", async () => {
    await sync();
    agency.requests = [];
    await sync();
    expect(agency.requests.filter((r) => /picture|document/.test(r))).toEqual([]);
  });

  it("gives a replaced picture a new address, because browsers keep the old one", async () => {
    await sync();
    const old = (await page()).homes.find((h) => h.id === "OBJ1")!.hero.path;
    agency.put("OBJ1", { Images: [{ _key: "OBJ1_M1", Url: `${agency.origin}/picture/new`, OrderNumber: 1 }] });
    await sync();
    const next = (await page()).homes.find((h) => h.id === "OBJ1")!.hero.path;
    expect(next).not.toBe(old);
    expect(await files.has(`media/${next}-960.webp`)).toBe(true);
  });

  it("hides a home that is taken down and keeps everything about it", async () => {
    await sync();
    agency.homes.delete("OBJ2");
    expect(await report()).toMatchObject({ report: { missing: ["OBJ2"] } });
    expect(await homes()).toEqual(["testgatan-1a"]);
    expect(tasksOf(await openLibrary(db))).toMatchObject([{ kind: "missing", id: "OBJ2" }]);
    agency.put("OBJ2", { StreetAddress: "PROVGATAN 2", slug: { current: "provgatan-2-al-obj2" } });
    await sync();
    expect(await homes()).toEqual(["provgatan-2", "testgatan-1a"]);
  });

  it("does not believe an empty profile until it has seen it twice", async () => {
    await sync();
    agency.homes.clear();
    expect(await report()).toMatchObject({ status: "failed", error: { code: "empty" } });
    expect(await homes()).toHaveLength(2);
    expect(await report()).toMatchObject({ status: "ok", report: { missing: ["OBJ1", "OBJ2"] } });
    expect(await homes()).toEqual([]);
  });

  it("keeps the last good version of a home whose page cannot be read, and takes in the others", async () => {
    await sync();
    agency.put("OBJ1", { HideAddress: true });
    agency.put("OBJ2", { StreetAddress: "PROVGATAN 2", slug: { current: "provgatan-2-al-obj2" }, Price: 7 });
    expect(await report()).toMatchObject({ status: "ok", report: { missing: [], unreadable: [{ id: "OBJ1" }] } });
    expect((await page()).homes.map((h) => h.price)).toEqual([7, 1_000_000]);
  });

  it("goes on without a picture that is broken at the source, and names it", async () => {
    agency.brokenPictures = true;
    const run = await report();
    expect(run).toMatchObject({ status: "ok" });
    expect("failedFiles" in run && run.failedFiles).toHaveLength(4);
    expect(await homes()).toEqual([]);
    agency.brokenPictures = false;
    await sync();
    expect(await homes()).toHaveLength(2);
  });

  it("never runs twice at once, and lets go of a run that was cut off", async () => {
    await db.own("insert into portal.sync_runs (source, started_by) values ('maklarringen.se', 'hand')");
    expect(await sync()).toEqual({ status: "busy" });
    await db.pg.exec("update portal.sync_runs set started_at = now() - interval '1 hour'");
    expect(await sync()).toMatchObject({ status: "ok" });
    expect((await openLibrary(db)).runs.map((r) => r.status)).toEqual(["ok", "failed"]);
  });

  it("gives two homes in the same house an address each", async () => {
    agency.put("OBJ3");
    await sync();
    expect(new Set(await homes()).size).toBe(3);
  });
});

describe("the Studio", () => {
  it("keeps a home of Adam's own through every reading, seen only when he opens it", async () => {
    await sync();
    const edit: ListingOverride = { id: "EGEN1", pictures: [{ id: "P1", sourceUrl: "", order: 1, kind: "photo" }] };
    const facts = { address: "Sjövägen 3", price: 5_000_000 };
    await runCommand(db, { do: "picture", id: "P1", picture: { path: "adam/p1", widths: [960], width: 3, height: 2, blur: "" } });
    await runCommand(db, { do: "own", id: "EGEN1", facts, edit });
    expect(await homes()).not.toContain("sjovagen-3");
    await runCommand(db, { do: "own", id: "EGEN1", facts, edit: { ...edit, visibility: "open", sellerApprovedAt: "2026-12-28" } });
    await sync();
    expect(await homes()).toContain("sjovagen-3");
    expect((await page()).homes.find((h) => h.slug === "sjovagen-3")).toMatchObject({ own: true, portalOnly: true });
  });
  it("never lets a held value out to the pages, in any language", async () => {
    await sync();
    await runCommand(db, { do: "edit", edit: { id: "OBJ1", hidden: [{ field: "operatingCost", also: ["operatingCostParts"], reason: { sv: "Per månad?", en: "Per month?" } }] } });
    for (const locale of ["sv", "en"]) {
      const text = JSON.stringify((await page(locale)).homes.find((h) => h.id === "OBJ1"));
      expect(text).not.toMatch(/operatingCost|Per månad/);
    }
  });
});
