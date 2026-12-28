import { PDFDocument, StandardFonts } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { emptyLibrary, hashCode, newCode, type Library, type Listing, type StaffCommand } from "@ljuset/domain";
import {
  askForLink, beginPhone, factorsOf, forgetPerson, openCircle, openDocument, openOwn, openWithStudioKey, peekKey, publish, readPortal, readPortalAs, readSession, runClient, runCommand, runStaff, saveLibrary, sendForm, showPhoneCode, seal, stamp, stepAt, totp, unseal, useKey, encrypt, decrypt,
  type Role,
} from "../src/index";
import { testDb } from "./setup";

let db: Awaited<ReturnType<typeof testDb>>;
const SECRET = "ett-prov-som-inte-hemligt-alls-2026";
const DAY = 86_400_000;
const soon = (ms: number) => new Date(Date.now() + ms).toISOString();
const adam = (command: StaffCommand) => runStaff(db, "adam", command);
const as = (role: Role, person: string | undefined, text: string) => db.as(role, (q) => q(text), person);
const client = (person: string, text: string) => as("portal_person", person, text);
const refused = (role: Role, person: string | undefined, text: string) => expect(as(role, person, text), `${person}: ${text}`).rejects.toThrow(/permission denied|row-level security/);
const codes: Record<string, string> = {};

async function invite(id: string, role: Exclude<StaffCommand & { do: "invite" }, never>["role"], more: Partial<StaffCommand & { do: "invite" }> = {}) {
  codes[id] = newCode();
  await adam({ do: "invite", id, role, contact: { name: `Test ${id}`, email: `${id}@example.test`, language: "sv" }, homes: ["OPEN1"], key: { id: `key-${id}`, hash: await hashCode(codes[id]) }, ...more });
}

beforeAll(async () => {
  db = await testDb();
  const picture = { path: "x", widths: [1], width: 1, height: 1, blur: "" };
  const listing = (id: string): Listing => ({
    id, slug: id.toLowerCase(), sourceUrl: "https://example.test", status: "for-sale", address: id, price: 1, highlights: [], description: ["Första", "Hemligt andra stycke"], areaTexts: [], viewings: [{ id: "V1", start: soon(DAY), bookable: true }],
    media: [{ id: `${id}-p`, sourceUrl: "", order: 0, kind: "photo" }],
    documents: [{ id: `${id}-open`, name: "Beskrivning", kind: "description", url: "https://example.test/a", access: "public" }, { id: `${id}-inner`, name: "Stadgar", kind: "statutes", url: "https://example.test/b", access: "public" }],
  });
  const at = new Date().toISOString();
  const stored = (id: string) => ({ listing: listing(id), firstSeen: at, lastSeen: at });
  const library: Library = {
    ...emptyLibrary(),
    media: { "OPEN1-p": picture, "OPEN2-p": picture, "DRAFT-p": picture },
    stores: [{ source: "maklarringen.se", syncedAt: at, listings: [stored("OPEN1"), stored("OPEN2")] }],
  };
  await db.as("portal_importer", (q) => saveLibrary(q, emptyLibrary(), library, "source"));
  const own: Library = { ...emptyLibrary(), stores: [{ source: "adam", syncedAt: at, listings: [stored("DRAFT")] }], edits: [{ id: "DRAFT", visibility: "draft", documents: [{ id: "ADAM-buyer", name: "Bara köparen", kind: "inspection", url: "https://example.test/c", access: "buyer" }] }] };
  await db.as("portal_studio", async (q) => {
    await saveLibrary(q, emptyLibrary(), own, "adam");
    await publish(q, { ...library, stores: [...library.stores, ...own.stores], edits: own.edits });
  }, "adam");
  await invite("mia", "member");
  await invite("sara", "seller", { home: "DRAFT", homes: [] });
  await invite("hjalp", "assistant", { homes: [], parts: ["clients"] });
  codes.viewing = newCode();
  await adam({ do: "viewing-key", listingId: "OPEN1", viewingId: "V1", until: soon(DAY), key: { id: "key-viewing", hash: await hashCode(codes.viewing), code: codes.viewing } });
  await adam({ do: "card", card: { id: "mia", note: "hemligt om mia" } });
});
afterAll(() => db.close());

const enter = async (code: string, options: Parameters<typeof useKey>[3] = {}) => {
  const done = await useKey(db, code, "test", options);
  if (done.status !== "open") throw new Error(done.status);
  return done;
};

describe("keys", () => {
  it("open the right account, tell nothing about others and are written down nowhere", async () => {
    expect(await peekKey(db, codes.mia!)).toMatchObject({ door: "open", kind: "personal", name: "Test mia" });
    expect(await peekKey(db, newCode())).toEqual({ door: "unknown" });
    const { token, personId } = await enter(codes.mia!);
    expect(personId).toBe("mia");
    expect(await readSession(db, token!)).toMatchObject({ personId: "mia", level: 1, roles: ["member"] });
    expect(await readSession(db, `${token}x`)).toBeUndefined();
    const { rows } = await db.pg.query("select * from portal.sessions, portal.invitations, portal.audit_log");
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(rows)).not.toContain(codes.mia);
  });
  it("from a viewing make a guest of that home, once", async () => {
    const guest = { name: "Gäst Ett", contact: "mia@example.test", language: "sv" as const, marketing: false };
    expect(await peekKey(db, codes.viewing!)).toEqual({ door: "ask-name", kind: "viewing", listingId: "OPEN1" });
    const first = await enter(codes.viewing!, { guest });
    expect(first.personId).not.toBe("mia");
    codes.guest = first.personId;
    expect(await enter(codes.viewing!, { signedIn: first.personId })).not.toHaveProperty("token");
    const { visits, people } = await openOwn(db, first.personId);
    expect(visits).toHaveLength(1);
    expect(people[0]).toMatchObject({ roles: ["viewing"], homes: [{ id: "OPEN1", as: "viewing" }] });
  });
  it("sent to an address go to the invited client, and the answer is the same for a stranger", async () => {
    expect(await askForLink(db, "MIA@example.test", "test")).toBe("sent");
    expect(await askForLink(db, "ingen@example.test", "test")).toBe("sent");
    const { messages } = await openCircle(db, "adam");
    const links = messages.filter((m) => m.kind === "signin");
    expect(links).toMatchObject([{ personId: "mia", to: "mia@example.test" }]);
    const link = links[0]!.text!;
    expect((await enter(link)).personId).toBe("mia");
    expect((await useKey(db, link, "test")).status).toBe("spent");
    expect((await openCircle(db, "hjalp")).messages.filter((m) => m.kind === "signin")).toEqual([]);
  });
  it("shut at once when Adam pauses the client", async () => {
    await invite("paus", "member");
    const { token } = await enter(codes.paus!);
    await adam({ do: "state", id: "paus", state: "paused" });
    expect(await readSession(db, token!)).toBeUndefined();
    expect((await useKey(db, codes.paus!, "test")).status).toBe("paused");
    expect((await openOwn(db, "paus")).people).toEqual([]);
  });
});

describe("trying to read someone else's", () => {
  beforeAll(async () => {
    const [visit] = (await openOwn(db, codes.guest!)).visits;
    await runClient(db, codes.guest!, { do: "diary", visitId: visit!.id, notes: "min egen anteckning", checks: ["light"], pictures: [] });
    await runClient(db, codes.guest!, { do: "feedback", visitId: visit!.id, interest: "yes", text: "till Adam" });
    await runClient(db, codes.guest!, { do: "ask", id: "q-guest", kind: "question", text: "en fråga" });
    await adam({ do: "observe", observation: { id: visit!.id, note: "Adams anteckning" } });
    await db.as("portal_studio", (q) => q("insert into portal.person_files (id, user_id, kind, file) values ('voice-guest', $1, 'voice', '{\"path\":\"private/a.webm\"}')", [codes.guest]), "adam");
  });
  const OWN = ["users", "roles", "memberships", "rooms", "room_homes", "attendances", "diaries", "feedback", "questions", "person_files"];
  it.each(OWN)("gives a client only their own rows in %s", async (table) => {
    const owner = table === "users" ? "id" : "user_id";
    for (const who of ["mia", codes.guest!]) for (const row of await client(who, `select ${owner} as who from portal.${table}`)) expect(row.who).toBe(who);
    expect(await as("portal_person", undefined, `select * from portal.${table}`)).toEqual([]);
  });
  it("gives a client none of Adam's own words", async () => {
    for (const table of ["client_cards", "observations", "invitations", "applications", "messages", "audit_log", "listings", "listing_overrides", "sessions", "passkeys", "second_factors", "challenges", "attempts"]) await refused("portal_person", "mia", `select * from portal.${table}`);
    expect(JSON.stringify(await openOwn(db, codes.guest!))).not.toContain("Adams anteckning");
  });
  it("keeps a client's own notes from Adam as well", async () => {
    await refused("portal_studio", "adam", "select * from portal.diaries");
    const circle = await openCircle(db, "adam");
    expect(JSON.stringify(circle)).toContain("till Adam");
    expect(JSON.stringify(circle)).not.toContain("min egen anteckning");
    expect(await as("portal_studio", "adam", "select kind from portal.person_files where kind = 'picture'")).toEqual([]);
  });
  it("lets no client give themselves more", async () => {
    await refused("portal_person", "mia", "insert into portal.roles (user_id, role) values ('mia', 'assistant')");
    await refused("portal_person", "mia", "insert into portal.memberships (user_id, listing_id, as_role) values ('mia', 'DRAFT', 'seller')");
    await refused("portal_person", "mia", "update portal.users set state = 'active'");
    await refused("portal_person", "mia", "update portal.attendances set checked_in_at = now()");
    await refused("portal_person", "mia", "update portal.questions set answer = 'ja'");
    await refused("portal_person", "mia", `insert into portal.questions (id, user_id, kind, text) values ('x', '${codes.guest}', 'question', 'x')`);
    const [visit] = (await openOwn(db, codes.guest!)).visits;
    await refused("portal_person", "mia", `insert into portal.diaries (attendance_id, user_id, diary) values ('${visit!.id}', '${codes.guest}', '{}')`);
    // Saying that the visit is one's own does not help either: the visit knows whose it is.
    await expect(client("mia", `insert into portal.diaries (attendance_id, user_id, diary) values ('${visit!.id}', 'mia', '{}')`)).rejects.toThrow();
    expect(await client("mia", `update portal.users set name = 'x' where id = '${codes.guest}' returning 1`)).toEqual([]);
    for (const table of [...OWN, "seller_consents", "previews"]) await refused("portal_person", "mia", `delete from portal.${table}`);
  });
  it("lets the door make guests and nothing more", async () => {
    await refused("portal_door", undefined, "insert into portal.roles (user_id, role) values ('mia', 'assistant')");
    await refused("portal_door", undefined, "insert into portal.memberships (user_id, listing_id, as_role) values ('mia', 'DRAFT', 'seller')");
    await refused("portal_door", undefined, "insert into portal.invitations (id, kind, user_id, code_hash, expires_at) values ('x', 'personal', 'adam', repeat('a', 64), now() + interval '1 minute')");
    await refused("portal_door", undefined, "update portal.users set email = 'x@example.test'");
    for (const table of ["client_cards", "rooms", "diaries", "feedback", "observations", "questions", "applications", "messages", "person_files", "seller_consents", "listings", "audit_log"]) await refused("portal_door", undefined, `select * from portal.${table}`);
  });
});

describe("the pages", () => {
  const of = async (person: string) => Object.fromEntries((await db.as("portal_person", (q) => readPortalAs(q, "sv"), person)).homes.map((h) => [h.id, h.locked ? "short" : `whole:${h.documents.map((d) => d.id).join(",")}`]));
  it("are short for a visitor, in the database and not only on the screen", async () => {
    const open = await db.as("anon", (q) => readPortal(q, "sv"));
    expect(open.homes.map((h) => h.id)).toEqual(["OPEN1", "OPEN2"]);
    expect(JSON.stringify(open)).not.toMatch(/Hemligt andra|DRAFT|Bara köparen/);
    expect(open.homes[0]!.documents.map((d) => d.id)).toEqual(["OPEN1-open"]);
    expect(await openDocument(db, "OPEN1-inner")).toBeUndefined();
    expect(await openDocument(db, "DRAFT-open")).toBeUndefined();
  });
  it("open by role: a guest one home, a member all, a seller their own draft, a paused client none", async () => {
    expect(await of(codes.guest!)).toEqual({ OPEN1: "whole:OPEN1-open,OPEN1-inner", OPEN2: "short" });
    expect(await of("mia")).toEqual({ OPEN1: "whole:OPEN1-open,OPEN1-inner", OPEN2: "whole:OPEN2-open,OPEN2-inner" });
    expect(await of("sara")).toEqual({ DRAFT: "whole:DRAFT-open,DRAFT-inner,ADAM-buyer", OPEN1: "short", OPEN2: "short" });
    expect(await of("paus")).toEqual({ OPEN1: "short", OPEN2: "short" });
    expect(Object.keys(await of("adam"))).toEqual(["OPEN1", "OPEN2"]);
  });
  it("shut a document to everyone but those it is meant for", async () => {
    for (const who of ["mia", codes.guest!]) expect(await openDocument(db, "ADAM-buyer", who), who).toBeUndefined();
    expect(await openDocument(db, "ADAM-buyer", "sara")).toMatchObject({ level: "buyer" });
    expect(await openDocument(db, "OPEN2-inner", codes.guest!)).toBeUndefined();
  });
});

describe("a preview", () => {
  const preview = { id: "pv", listingId: "DRAFT", from: soon(-1000), until: soon(3 * DAY), chosen: [] };
  const sql = (consent: string, days = 3) => `insert into portal.previews (id, listing_id, from_at, until_at, consent_id) values ('sql', 'DRAFT', now(), now() + interval '${days} days', '${consent}')`;
  it("is stopped by the database without rules, without a yes and beyond the time agreed on", async () => {
    await refused("portal_studio", "adam", sql("none"));
    await runClient(db, "sara", { do: "consent", id: "yes", listingId: "DRAFT", says: "yes", name: "Sara", text: "Jag har läst", version: "1" });
    await refused("portal_studio", "adam", sql("yes"));
    await adam({ do: "rules", rules: { preview: { days: 7 } } });
    await refused("portal_studio", "adam", sql("yes", 8));
    await refused("portal_studio", "hjalp", sql("yes"));
    await expect(runClient(db, "mia", { do: "consent", id: "no", listingId: "DRAFT", says: "yes", name: "Mia", text: "x", version: "1" })).rejects.toThrow("listingId");
    await refused("portal_person", "mia", "insert into portal.seller_consents (id, listing_id, user_id, name, says, how, text, version) values ('x', 'DRAFT', 'mia', 'x', 'yes', 'portal', 'x', '1')");
    await refused("portal_studio", "adam", "update portal.seller_consents set says = 'yes'");
  });
  it("lets members in while it lasts, tells them, and shuts at once", async () => {
    const circle = await adam({ do: "preview", preview });
    expect(circle.messages.filter((m) => m.kind === "preview").map((m) => m.personId)).toEqual(["mia"]);
    const { homes } = await db.as("portal_person", (q) => readPortalAs(q, "sv"), "mia");
    expect(homes[0]).toMatchObject({ id: "DRAFT", early: preview.until });
    expect((await db.as("portal_person", (q) => readPortalAs(q, "sv"), codes.guest)).homes.map((h) => h.id)).not.toContain("DRAFT");
    expect((await db.as("anon", (q) => readPortal(q, "sv"))).homes.map((h) => h.id)).not.toContain("DRAFT");
    await adam({ do: "stop-preview", id: "pv" });
    expect((await db.as("portal_person", (q) => readPortalAs(q, "sv"), "mia")).homes.map((h) => h.id)).not.toContain("DRAFT");
  });
});

describe("the assistant", () => {
  it("does what is switched on, in the database too", async () => {
    await runStaff(db, "hjalp", { do: "card", card: { id: "mia", note: "ny" } });
    await expect(runCommand(db, { do: "edit", edit: { id: "OPEN1", set: { headline: "x" } } }, "hjalp")).rejects.toThrow(/row-level security|permission denied/);
    expect(await as("portal_studio", "hjalp", "update portal.listing_overrides set edit = edit returning 1")).toEqual([]);
    expect(await as("portal_studio", "hjalp", "select * from portal.audit_log")).toEqual([]);
    expect(await as("portal_studio", "hjalp", "select * from portal.feedback")).toEqual([]);
  });
  it("never removes a client and never gives anyone the Studio", async () => {
    await expect(runStaff(db, "hjalp", { do: "state", id: "mia", state: "leaving" })).rejects.toThrow("owner");
    await expect(as("portal_studio", "hjalp", "select portal.forget_person('mia')")).rejects.toThrow("permission denied");
    await refused("portal_studio", "hjalp", "update portal.users set state = 'leaving' where id = 'mia'");
    await refused("portal_studio", "hjalp", "insert into portal.roles (user_id, role) values ('mia', 'assistant')");
    await refused("portal_studio", "hjalp", "insert into portal.invitations (id, kind, user_id, code_hash, expires_at) values ('x', 'personal', 'hjalp', repeat('b', 64), now())");
    expect(await as("portal_studio", "hjalp", "update portal.users set email = 'x@example.test' where id in ('adam', 'hjalp') returning 1")).toEqual([]);
    await refused("portal_studio", "adam", "insert into portal.roles (user_id, role) values ('mia', 'owner')");
  });
});

describe("two factors", () => {
  it("follow the standard for codes from an app", () => {
    // RFC 6238, appendix B, the last six of the eight digits.
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect([59, 1111111109, 20000000000].map((s) => totp(secret, stepAt(s * 1000)))).toEqual(["287082", "081804", "353130"]);
  });
  it("stand between Adam's first key and the Studio", async () => {
    expect((await openWithStudioKey(db, false, "test")).status).toBe("wrong");
    const first = await openWithStudioKey(db, true, "test");
    if (first.status !== "open") throw new Error();
    const session = (await readSession(db, first.token))!;
    expect(session).toMatchObject({ personId: "adam", level: 1 });
    const secret = (await beginPhone(db, session, SECRET))!;
    expect(await showPhoneCode(db, session, SECRET, "000000")).toBe("wrong");
    const code = totp(secret, stepAt(Date.now()));
    expect(await showPhoneCode(db, session, SECRET, code)).toBe("open");
    expect(await readSession(db, first.token)).toMatchObject({ level: 2 });
    expect(await factorsOf(db, "adam")).toEqual({ passkeys: [], phone: true });
    const next = await openWithStudioKey(db, true, "test");
    if (next.status !== "open") throw new Error();
    const later = (await readSession(db, next.token))!;
    // Neither the same code again nor a new phone without the old one.
    expect(await showPhoneCode(db, later, SECRET, code)).toBe("wrong");
    expect(await beginPhone(db, later, SECRET)).toBeUndefined();
    const { rows } = await db.pg.query<{ secret: string }>("select secret from portal.second_factors");
    expect(rows[0]!.secret).not.toContain(secret);
    expect(decrypt(SECRET, encrypt(SECRET, "åäö"))).toBe("åäö");
  });
  it("are not guessed: after six tries the door waits", async () => {
    const opened = await openWithStudioKey(db, true, "test");
    if (opened.status !== "open") throw new Error();
    const s = (await readSession(db, opened.token))!;
    let last = "";
    for (let n = 0; n < 7; n++) last = await showPhoneCode(db, s, SECRET, "111111");
    expect(last).toBe("wait");
  });
  it("lock the Studio when it has been left alone", async () => {
    const opened = await openWithStudioKey(db, true, "test");
    if (opened.status !== "open") throw new Error();
    await db.own("update portal.sessions set seen_at = now() - interval '31 minutes' where user_id = 'adam'");
    expect(await readSession(db, opened.token)).toBeUndefined();
  });
});

describe("documents and forms", () => {
  it("carry the name of whoever they were made for, on every page", async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    pdf.addPage().drawText("Ett", { font });
    pdf.addPage([842, 595]);
    const before = await pdf.save();
    const after = await stamp(before, "Åsa Prov Łuk", "Personligt exemplar");
    expect((await PDFDocument.load(after)).getPageCount()).toBe(2);
    expect(after.length).toBeGreaterThan(before.length);
  });
  it("open by a sealed link that cannot be changed and runs out", () => {
    const link = seal(SECRET, "doc.mia", 1000);
    expect(unseal(SECRET, link, 999)).toEqual({ text: "doc.mia", expired: false });
    expect(unseal(SECRET, link, 1000)).toEqual({ text: "doc.mia", expired: true });
    const [body, mark] = link.split(".");
    expect(unseal(SECRET, `${Buffer.from("9999.doc.sara").toString("base64url")}.${mark}`)).toBeUndefined();
    expect(unseal("en annan hemlighet", `${body}.${mark}`)).toBeUndefined();
    expect(unseal(SECRET, "skräp")).toBeUndefined();
  });
  it("arrive at Adam's desk, and stop coming from a machine", async () => {
    const lead = { kind: "access" as const, name: "Någon", contact: "x@example.test", marketingConsent: false };
    expect(await sendForm(db, lead, "one")).toBe("delivered");
    expect((await openCircle(db, "adam")).applications).toMatchObject([{ name: "Någon", marketing: false }]);
    for (let n = 0; n < 9; n++) await sendForm(db, lead, "one");
    expect(await sendForm(db, lead, "one")).toBe("wait");
  });
});

describe("being forgotten", () => {
  it("takes everything, leaves the seller's written answer, and only that it happened in the log", async () => {
    await expect(forgetPerson(db, codes.guest!, "mia")).rejects.toThrow("permission denied");
    await expect(forgetPerson(db, "adam", "adam")).rejects.toThrow("permission denied");
    const removed: string[] = [];
    await forgetPerson(db, codes.guest!, codes.guest!, { remove: async (p: string) => void removed.push(p) } as never);
    expect(removed).toEqual(["private/a.webm"]);
    await forgetPerson(db, "sara", "sara");
    const circle = await openCircle(db, "adam");
    expect(circle.people.map((p) => p.id)).not.toContain(codes.guest);
    expect(circle.consents).toMatchObject([{ id: "yes", name: "Sara" }]);
    const { rows } = await db.pg.query<{ text: string }>("select to_jsonb(l)::text as text from portal.audit_log l where \"table\" in ('users', 'roles', 'diaries', 'feedback')");
    expect(rows.some((r) => r.text.includes("forget"))).toBe(true);
    for (const word of ["Gäst Ett", "Test mia", "mia@example.test", "hemligt om mia", "min egen anteckning"]) expect(rows.map((r) => r.text).join()).not.toContain(word);
  });
  it("happens by itself ten minutes after Adam has removed someone", async () => {
    await adam({ do: "state", id: "mia", state: "leaving" });
    expect((await openCircle(db, "adam")).people.map((p) => p.id)).toContain("mia");
    await db.own("update portal.users set data = data || jsonb_build_object('leavingAt', portal.iso(now() - interval '11 minutes')) where id = 'mia'");
    expect((await openCircle(db, "adam")).people.map((p) => p.id)).not.toContain("mia");
  });
});
