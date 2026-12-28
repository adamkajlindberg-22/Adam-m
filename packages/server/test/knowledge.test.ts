import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { emptyLayer, emptyLibrary, hashCode, newCode, type DocumentPage, type Library, type Listing, type StaffCommand } from "@ljuset/domain";
import type { Model } from "@ljuset/concierge";
import { announce, ask, checkSources, forgetPerson, loadLibrary, openCircle, openLibrary, openOwn, publish, readDocuments, readPortalAs, runClient, runCommand, runStaff, saveLibrary, type Role } from "../src/index";
import { testDb, testFiles } from "./setup";

let db: Awaited<ReturnType<typeof testDb>>;
let files: Awaited<ReturnType<typeof testFiles>>;
const adam = (command: StaffCommand) => runStaff(db, "adam", command);
const as = (role: Role, person: string | undefined, text: string) => db.as(role, (q) => q(text), person);
const refused = (role: Role, person: string | undefined, text: string) => expect(as(role, person, text), `${person}: ${text}`).rejects.toThrow(/permission denied|row-level security/);
const portal = (person: string) => db.as("portal_person", (q) => readPortalAs(q, "sv"), person);

const PAGES: Record<string, DocumentPage[]> = {
  "open-inner": [{ page: 4, text: "12 § En bostadsrättshavare får upplåta sin lägenhet i andra hand om styrelsen ger sitt samtycke på blankett Lönnen." }],
  "open-ar": [{ page: 6, text: "Flerårsöversikt   2025   2024\nÅrsavgift per kvm upplåten med bostadsrätt   820   790\nSkuldsättning per kvm upplåten med bostadsrätt   12 500   12 700\nSparande per kvm   210   180\nRäntekänslighet   15,2   16,1" }],
  "draft-inner": [{ page: 1, text: "HEMLIGT om den dolda bostaden" }],
};
const read = async (bytes: Uint8Array) => PAGES[new TextDecoder().decode(bytes)] ?? [];

beforeAll(async () => {
  db = await testDb();
  files = await testFiles();
  const picture = { path: "x", widths: [1], width: 1, height: 1, blur: "" };
  const listing = (id: string, more: Partial<Listing> = {}): Listing => ({
    id, slug: id.toLowerCase(), sourceUrl: "https://example.test", status: "for-sale", address: `${id}gatan 1`, municipality: "Täby", rooms: 3, price: 3_000_000, highlights: [], description: ["Första"], areaTexts: [], viewings: [],
    media: [{ id: `${id}-p`, sourceUrl: "", order: 0, kind: "photo" }],
    documents: [{ id: `${id}-inner`, name: "Stadgar", kind: "statutes", url: "https://example.test/b", access: "public" }, { id: `${id}-ar`, name: "Årsredovisning 2025", kind: "annual-report", url: "https://example.test/c", access: "public" }],
    ...more,
  });
  const at = new Date().toISOString();
  const stored = (id: string) => ({ listing: listing(id), firstSeen: at, lastSeen: at });
  const paper = (id: string) => ({ path: `${id}.pdf`, size: 1, hash: `v1-${id}` });
  const library: Library = {
    ...emptyLibrary(),
    media: { "OPEN-p": picture, "DRAFT-p": picture },
    documents: { "OPEN-inner": paper("open-inner"), "OPEN-ar": paper("open-ar"), "DRAFT-inner": paper("draft-inner") },
    stores: [{ source: "maklarringen.se", syncedAt: at, listings: [stored("OPEN"), stored("DRAFT")] }],
  };
  await db.as("portal_importer", (q) => saveLibrary(q, emptyLibrary(), library, "source"));
  await runCommand(db, { do: "edit", edit: { id: "DRAFT", visibility: "hidden" } });
  for (const id of ["open-inner", "open-ar", "draft-inner"]) await files.write(`documents/${id}.pdf`, new TextEncoder().encode(id));
  for (const [id, role, homes] of [["mia", "member", []], ["gast", "viewing", []], ["olle", "member", []]] as const)
    await adam({ do: "invite", id, role, contact: { name: `Test ${id}`, email: `${id}@example.test`, language: "sv" }, homes: [...homes], key: { id: `key-${id}`, hash: await hashCode(newCode()) } });
});
afterAll(() => db.close());

describe("documents", () => {
  it("are read a few at a time, and once for each version", async () => {
    expect(await readDocuments({ db, files, read, most: 2 })).toMatchObject({ read: [{ pages: 1 }, { pages: 1 }], left: 1 });
    expect(await readDocuments({ db, files, read })).toMatchObject({ read: [{ pages: 1 }], left: 0 });
    expect(await readDocuments({ db, files, read })).toEqual({ read: [], left: 0 });
    const library = await openLibrary(db);
    expect(library.documents["OPEN-ar"]!.report).toMatchObject({ year: 2025, page: 6, years: [{ year: 2025, feePerArea: 820, debtPerOwnedArea: 12_500 }, { year: 2024 }] });
    // A new version of the file is read again, and until then nothing is said to have been read.
    const next = { ...library, documents: { ...library.documents, "OPEN-ar": { path: "open-ar.pdf", size: 2, hash: "v2" } } };
    await db.as("portal_importer", (q) => saveLibrary(q, library, next, "source"));
    expect((await openLibrary(db)).documents["OPEN-ar"]).toEqual({ path: "open-ar.pdf", size: 2, hash: "v2" });
    expect((await readDocuments({ db, files, read })).read).toHaveLength(1);
  });
  it("one that cannot be read does not stop the others", async () => {
    const before = await openLibrary(db);
    await db.as("portal_importer", (q) => saveLibrary(q, before, { ...before, documents: { ...before.documents, "OPEN-ar": { ...before.documents["OPEN-ar"]!, hash: "v3" } } }, "source"));
    expect((await readDocuments({ db, files, read: async () => { throw new Error("broken"); } })).read).toEqual([{ id: "OPEN-ar", name: "Årsredovisning 2025", pages: 0, error: "broken" }]);
    expect((await readDocuments({ db, files, read })).left).toBe(0);
    await db.pg.query("delete from portal.document_reads where document_id = 'OPEN-ar'");
    await readDocuments({ db, files, read });
  });
  it("give their text only to those who may open them", async () => {
    const seen = async (role: Role, who?: string) => (await db.as(role, (q) => q<{ id: string }>("select distinct document_id as id from portal.document_pages order by 1"), who)).map((r) => r.id);
    expect(await seen("portal_person", "mia")).toEqual(["OPEN-ar", "OPEN-inner"]);
    // Signed in, but not for this home.
    expect(await seen("portal_person", "gast")).toEqual([]);
    await refused("anon", undefined, "select * from portal.document_pages");
    await refused("portal_door", undefined, "select * from portal.document_pages");
    await refused("portal_person", "mia", "delete from portal.document_pages");
    await refused("portal_studio", "adam", "insert into portal.document_pages (document_id, page, text) values ('OPEN-ar', 9, 'x')");
    const home = (await portal("mia")).homes.find((h) => h.id === "OPEN")!;
    expect(home.documents.map((d) => [d.id, d.read, d.report?.year])).toEqual([["OPEN-inner", true, undefined], ["OPEN-ar", true, 2025]]);
  });
});

describe("a talk with the concierge", () => {
  const today = "2026-12-28";
  const question = async (me: string, text: string, more: { model?: Model; talkId?: string; here?: string } = {}) =>
    ask({ db, me, portal: await portal(me), asked: { talkId: more.talkId ?? `talk-${me}`, question: text, locale: "sv", ...(more.here ? { here: more.here } : {}) }, today, ...(more.model ? { model: more.model } : {}) });

  it("answers from the sources, with the page, and is kept as the client's own", async () => {
    const { answer, state } = await question("mia", "Får jag hyra ut i andra hand?", { here: "OPEN" });
    expect(state).toBe("off");
    expect(answer).toMatchObject({ by: "sources", sources: [[{ kind: "document", page: 4, documentId: "OPEN-inner" }], expect.anything()] });
    await question("mia", "Hur mår föreningen?", { here: "OPEN" });
    const [talk, ...rest] = (await openOwn(db, "mia")).talks;
    expect(rest).toEqual([]);
    expect(talk).toMatchObject({ id: "talk-mia", listingId: "OPEN", turns: [{ question: "Får jag hyra ut i andra hand?" }, { question: "Hur mår föreningen?" }] });
    expect(talk).not.toHaveProperty("sharedAt");
  });
  it("tells someone without the right nothing about what the document says", async () => {
    const { answer } = await question("gast", "Får jag hyra ut OPENgatan 1 i andra hand?");
    expect(JSON.stringify(answer)).not.toMatch(/Lönnen|OPEN-inner/);
    expect(JSON.stringify((await question("mia", "Vad vet du om DRAFTgatan 1? Vad står i dokumenten?", { talkId: "talk-2" })).answer)).not.toMatch(/HEMLIGT|DRAFT-inner/);
  });
  it("is nobody else's, not even Adam's, until it is sent to him", async () => {
    expect((await openOwn(db, "olle")).talks).toEqual([]);
    expect((await openCircle(db, "adam")).talks).toEqual([]);
    expect(await as("portal_studio", "adam", "select * from portal.conversation_turns")).toEqual([]);
    await refused("portal_person", "olle", "insert into portal.conversation_turns (id, conversation_id, user_id, turn) values ('x', 'talk-mia', 'olle', '{}')".replace("'olle', '{}'", "'mia', '{}'"));
    await expect(question("olle", "Hej", { talkId: "talk-mia" })).rejects.toThrow();
    const sent = await runClient(db, "mia", { do: "ask", id: "q-talk", kind: "question", text: "Kan du svara på det här?", talkId: "talk-mia" });
    expect(sent.talks.find((t) => t.id === "talk-mia")!.sharedAt).toBeTruthy();
    expect((await openCircle(db, "adam")).talks.map((t) => [t.id, t.turns.length])).toEqual([["talk-mia", 2]]);
    // What is said afterwards stays with the client.
    await new Promise((r) => setTimeout(r, 5));
    await question("mia", "Vad är en pantsättningsavgift?");
    expect((await openCircle(db, "adam")).talks[0]!.turns).toHaveLength(2);
    expect((await openOwn(db, "mia")).talks.find((t) => t.id === "talk-mia")!.turns).toHaveLength(3);
  });
  it("goes on when a general talk turns to one home", async () => {
    await question("olle", "Vad är vinstskatten på en bostadsrätt?", { talkId: "talk-olle" });
    expect((await openOwn(db, "olle")).talks[0]).not.toHaveProperty("listingId");
    await question("olle", "Hur mår föreningen?", { talkId: "talk-olle", here: "OPEN" });
    expect((await openOwn(db, "olle")).talks[0]).toMatchObject({ listingId: "OPEN", turns: [{}, {}] });
    // Whose the talk is can never be changed.
    await refused("portal_person", "olle", "update portal.conversations set user_id = 'mia'");
    await refused("portal_person", "olle", "update portal.conversations set started_at = now()");
    await runClient(db, "olle", { do: "forget-talk" });
  });
  it("can be thrown away by the client and by nobody else", async () => {
    await runClient(db, "olle", { do: "forget-talk" });
    expect((await openOwn(db, "mia")).talks).toHaveLength(2);
    await refused("portal_studio", "adam", "delete from portal.conversations");
    expect((await runClient(db, "mia", { do: "forget-talk", id: "talk-2" })).talks.map((t) => t.id)).toEqual(["talk-mia"]);
    expect((await runClient(db, "mia", { do: "forget-talk" })).talks).toEqual([]);
    expect((await db.pg.query("select * from portal.conversation_turns where user_id = 'mia'")).rows).toEqual([]);
  });

  const writes = (text: string): Model & { asked: number } => {
    const m = { asked: 0, write: async (o: Parameters<Model["write"]>[0]) => { m.asked++; o.onText(text); } };
    return m;
  };
  it("asks an AI only with a budget from Adam and a yes from the client", async () => {
    const model = writes("Avgiften är 1 krona [1]. Styrelsen måste ge sitt samtycke [1].");
    const go = () => question("olle", "Får jag hyra ut OPENgatan 1 i andra hand?", { model });
    expect((await go()).state).toBe("off");
    await adam({ do: "rules", rules: { ai: { monthly: 100 } } });
    expect((await go()).state).toBe("no-consent");
    expect(model.asked).toBe(0);
    await runClient(db, "olle", { do: "ai", yes: true });
    const { state, answer } = await go();
    expect(state).toBe("on");
    // The invented figure never reaches the reader.
    expect(answer).toMatchObject({ by: "ai", withheld: 1 });
    expect(answer.text).toContain("Styrelsen måste ge sitt samtycke [1].");
    expect(answer.text).not.toContain("1 krona");
  });
  it("stops asking when the month's money is spent, and answers all the same", async () => {
    await db.pg.query("insert into portal.ai_usage (user_id, kind, cost) values ('mia', 'chat', 100.5)");
    const model = writes("Hej");
    const { state, answer } = await question("olle", "Får jag hyra ut OPENgatan 1 i andra hand?", { model });
    expect([state, answer.by, model.asked]).toEqual(["spent", "sources", 0]);
    await db.pg.query("update portal.ai_usage set at = now() - interval '40 days'");
    expect((await question("olle", "Får jag hyra ut OPENgatan 1 i andra hand?", { model: writes("Styrelsen måste ge sitt samtycke [1].") })).state).toBe("on");
    await runClient(db, "olle", { do: "ai", yes: false });
  });
  it("what it cost is Adam's to see, and what others asked for is not", async () => {
    await refused("portal_person", "olle", "select * from portal.ai_usage");
    await refused("portal_person", "olle", "insert into portal.ai_usage (user_id, kind, cost) values ('mia', 'chat', 1)");
    await refused("portal_person", "olle", "delete from portal.ai_usage");
    await refused("anon", undefined, "select * from portal.ai_spent()");
    expect(await as("portal_studio", "adam", "select kind, cost from portal.ai_usage")).toHaveLength(1);
  });
});

describe("what a client saves", () => {
  it("is theirs, and only their searches are seen by Adam", async () => {
    const wish = { id: "w1", areas: ["taby" as const], rooms: 3 };
    await runClient(db, "mia", { do: "wish", wish });
    await runClient(db, "mia", { do: "plan", plan: { saved: ["OPEN"], numbers: { down: 400_000 }, places: [{ name: "Jobbet", lat: 59.33, lng: 18.06 }] } });
    expect((await openOwn(db, "olle")).plans).toEqual([]);
    expect((await openOwn(db, "olle")).wishes).toEqual([]);
    expect((await openOwn(db, "mia")).plans).toMatchObject([{ id: "mia", saved: ["OPEN"] }]);
    expect((await openCircle(db, "adam")).wishes).toMatchObject([{ id: "w1", personId: "mia" }]);
    await refused("portal_studio", "adam", "select * from portal.plans");
    await refused("portal_person", "olle", "insert into portal.saved_searches (id, user_id, wish) values ('w2', 'mia', '{}')");
    await refused("portal_person", "olle", "insert into portal.plans (user_id, plan) values ('mia', '{}')");
    await expect(runClient(db, "olle", { do: "wish", wish: { ...wish, rooms: 9 } })).rejects.toThrow();
    // Changing somebody else's row touches nothing.
    expect(await as("portal_person", "olle", "update portal.saved_searches set wish = '{}' returning id")).toEqual([]);
    expect(await as("portal_person", "olle", "delete from portal.saved_searches returning id")).toEqual([]);
  });
  it("a home that fits is told of once, to those who want to know", async () => {
    await runClient(db, "olle", { do: "wish", wish: { id: "w-olle", areas: ["taby"], rooms: 4 } });
    const before = await openLibrary(db);
    await runCommand(db, { do: "edit", edit: { id: "DRAFT", visibility: "open" } });
    const told = (await openCircle(db, "adam")).messages.filter((m) => m.kind === "match");
    expect(told.map((m) => [m.personId, m.listingId])).toEqual([["mia", "DRAFT"]]);
    const after = await openLibrary(db);
    await db.as("portal_studio", (q) => announce(q, after, after), "adam");
    expect((await openCircle(db, "adam")).messages.filter((m) => m.kind === "match")).toHaveLength(1);
    await db.as("portal_studio", async (q) => publish(q, await loadLibrary(q)), "adam");
    expect(before.edits).toHaveLength(1);
  });
  it("goes with them when they leave", async () => {
    await question("mia");
    await forgetPerson(db, "mia", "mia");
    for (const table of ["conversations", "conversation_turns", "saved_searches", "plans"])
      expect((await db.pg.query(`select * from portal.${table} where user_id = 'mia'`)).rows, table).toEqual([]);
    expect((await db.pg.query("select user_id from portal.ai_usage where cost > 100")).rows).toEqual([{ user_id: null }]);
  });
  const question = async (me: string) => ask({ db, me, portal: await portal(me), asked: { talkId: "last", question: "Hej", locale: "sv" }, today: "2026-12-28" });
});

describe("general knowledge", () => {
  it("Adam's own answer reaches everyone, and only he and those he trusts with homes can write one", async () => {
    const guide = { ...emptyLayer(), entries: [{ id: "eget-svar", topic: "building" as const, title: { sv: "Dragiga fönster", en: "Draughty windows" }, answer: { sv: "Täta dem med list.", en: "Seal them." }, detail: { sv: "", en: "" }, questions: { sv: ["Vad gör jag åt dragiga fönster?"], en: [] }, checkEveryDays: 365 }] };
    await runCommand(db, { do: "guide", guide });
    expect((await portal("olle")).guide?.entries[0]!.id).toBe("eget-svar");
    const { answer } = await ask({ db, me: "olle", portal: await portal("olle"), asked: { talkId: "t-guide", question: "Vad gör jag åt dragiga fönster?", locale: "sv" }, today: "2026-12-28" });
    expect(answer.text).toContain("Täta dem med list.");
    await refused("portal_person", "olle", "update portal.guide set edit = '{}'");
    await refused("portal_importer", undefined, "update portal.guide set edit = '{}'");
    const { rows } = await db.pg.query("select by, \"table\" from portal.audit_log where \"table\" = 'guide'");
    expect(rows).toEqual([{ by: "portal_studio:adam", table: "guide" }]);
  });
  it("a source that has changed is found, and one that does not answer is left for later", async () => {
    const quotes = (await import("../knowledge/quotes.json")).default as Record<string, { quotes: string[] }>;
    const [first, second, third] = Object.keys(quotes);
    const open = async (url: string) => {
      if (url === first) return `<html><script>x</script><p>${quotes[first]!.quotes.join("</p><p>").replaceAll(" ", "&nbsp;")}</p>`;
      if (url === second) return "<p>Den här sidan har fått ny text</p>";
      throw new Error("no answer");
    };
    const checks = await checkSources({ db, today: "2026-12-28", most: 3, open });
    expect(checks.map((c) => [c.url, c.ok])).toEqual([[first, true], [second, false]]);
    expect(checks[1]!.lost).toEqual(quotes[second!]!.quotes);
    const again: string[] = [];
    await checkSources({ db, today: "2026-12-28", most: 1, open: async (url) => { again.push(url); return ""; } });
    expect(again).toEqual([third]);
    expect(await as("portal_studio", "adam", "select url from portal.knowledge_sources")).toHaveLength(3);
    await refused("portal_person", "olle", "select * from portal.knowledge_sources");
  });
});

it("every table has the rules of the rows switched on", async () => {
  const { rows } = await db.pg.query("select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'portal' and c.relkind = 'r' and not c.relrowsecurity");
  expect(rows).toEqual([]);

});
