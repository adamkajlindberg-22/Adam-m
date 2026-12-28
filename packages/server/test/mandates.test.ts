import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buyersLike, emptyCircle, emptyLibrary, hashCode, likenessOf, newCode, saleNumbers, suits, textToAsk, records, type ClientCommand, type Library, type Likeness, type Listing, type Person, type StaffCommand, type Wish } from "@ljuset/domain";
import { addIntakePicture, addReceipt, countView, forgetPerson, openCircle, openOwn, openPersonFile, peekKey, postLetter, publish, readPortalAs, remind, runClient, runStaff, saveLibrary, sendForm, useKey, openDocument, type Role } from "../src/index";
import sharp from "sharp";
import { testDb, testFiles } from "./setup";

let db: Awaited<ReturnType<typeof testDb>>;
let files: Awaited<ReturnType<typeof testFiles>>;
let library: Library;
const DAY = 86_400_000;
const soon = (ms: number) => new Date(Date.now() + ms).toISOString();
const adam = (command: StaffCommand) => runStaff(db, "adam", command);
const mine = (who: string, command: ClientCommand) => runClient(db, who, command, files);
const as = (role: Role, person: string | undefined, text: string) => db.as(role, (q) => q(text), person);
const refused = (role: Role, person: string | undefined, text: string) => expect(as(role, person, text), `${person}: ${text}`).rejects.toThrow(/permission denied|row-level security/);
const codes: Record<string, string> = {};
const contact = (id: string) => ({ name: `Test ${id}`, email: `${id}@example.test`, language: "sv" as const });

async function invite(id: string, role: (StaffCommand & { do: "invite" })["role"], more: Partial<StaffCommand & { do: "invite" }> = {}) {
  codes[id] = newCode();
  await adam({ do: "invite", id, role, contact: contact(id), homes: [], key: { id: `key-${id}`, hash: await hashCode(codes[id]) }, ...more });
}
const intake = { id: "in1", personId: "rut", address: "Provgatan 1", area: "taby" as const, rooms: 3, livingArea: 70, elevator: true, ideas: [], steps: [{ what: "Fotografering" }], quotes: [], without: [], greeting: "Hej" };

beforeAll(async () => {
  db = await testDb();
  files = await testFiles();
  const picture = { path: "x", widths: [1], width: 1, height: 1, blur: "" };
  const listing = (id: string, more: Partial<Listing>): Listing => ({
    id, slug: id.toLowerCase(), sourceUrl: "https://example.test", status: "for-sale", address: id, highlights: [], description: ["Ett", "Två"], areaTexts: [], viewings: [{ id: "V1", start: soon(DAY), bookable: true }],
    media: [{ id: `${id}-p`, sourceUrl: "", order: 0, kind: "photo" }], documents: [{ id: `${id}-inner`, name: "Stadgar", kind: "statutes", url: "https://example.test/b", access: "public" }], ...more,
  });
  const at = new Date().toISOString();
  library = {
    ...emptyLibrary(),
    media: { "HOME1-p": picture, "HOME2-p": picture },
    stores: [{ source: "maklarringen.se", syncedAt: at, listings: [listing("HOME1", { municipality: "Täby", rooms: 3, livingArea: 72, price: 3_000_000, monthlyFee: 4000, elevator: false, balcony: true, headline: "Rubrik" }), listing("HOME2", { municipality: "Vaxholm" })].map((l) => ({ listing: l, firstSeen: at, lastSeen: at })) }],
  };
  await db.as("portal_importer", (q) => saveLibrary(q, emptyLibrary(), library, "source"));
  await db.as("portal_studio", (q) => publish(q, library), "adam");
  await invite("mia", "member");
  await invite("bo", "member");
  await invite("sara", "seller", { home: "HOME1" });
  await invite("stig", "seller", { home: "HOME2" });
  await invite("hjalp", "assistant", { parts: ["viewings"] });
}, 60_000);
afterAll(() => db.close());

describe("the buyers' queue", () => {
  const wish = (more: Partial<Wish>): Wish => ({ id: "w", personId: "p", areas: [], createdAt: "", ...more });
  it("counts in the database exactly as in the domain", async () => {
    const homes: Likeness[] = [{}, { area: "taby" }, { area: "vaxholm", rooms: 3, livingArea: 70 }, { area: "taby", rooms: 2, price: 3e6, fee: 5000, elevator: false, outdoor: false }, { rooms: 4.5, elevator: true, outdoor: true }];
    const wishes = [{}, { areas: ["taby"] }, { areas: ["taby", "vaxholm"], rooms: 3 }, { livingArea: 71 }, { price: 2.9e6 }, { price: 3e6, fee: 4999 }, { elevator: true }, { outdoor: true }, { elevator: false, rooms: 4 }] as Partial<Wish>[];
    for (const home of homes)
      for (const w of wishes) {
        const { rows } = await db.pg.query<{ fits: boolean }>("select portal.suits($1::jsonb, $2::jsonb) as fits", [JSON.stringify(home), JSON.stringify(wish(w))]);
        expect(rows[0]!.fits, JSON.stringify([home, w])).toBe(suits(home, wish(w)));
      }
    for (const h of [{ municipality: "Täby", roomCount: 3, balcony: true }, { municipality: "Österåkers kommun", patio: true, elevator: false }, { municipality: "Upplands Väsby", price: 1, monthlyFee: 2, livingArea: 3 }, { municipality: "Solna" }]) {
      const { rows } = await db.pg.query<{ like: Likeness }>("select portal.likeness($1::jsonb) as like", [JSON.stringify(h)]);
      expect(rows[0]!.like).toEqual(JSON.parse(JSON.stringify(likenessOf({ roomCount: undefined, balcony: undefined, patio: undefined, livingArea: undefined, price: undefined, monthlyFee: undefined, elevator: undefined, ...h }))));
    }
  });
  it("counts people and not searches, and neither the paused, those who work here nor the seller", () => {
    const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, language: "sv", state: "active", roles: ["member"], homes: [], notices: {} as never, createdAt: "", ...more });
    const circle = { ...emptyCircle(), people: [person("a"), person("b", { state: "paused" }), person("c", { roles: ["assistant"] }), person("d")], wishes: ["a", "a", "b", "c", "d", "gone"].map((personId, i) => wish({ id: `w${i}`, personId })) };
    expect(buyersLike(circle, { area: "taby" })).toBe(2);
    expect(buyersLike(circle, { area: "taby" }, (p) => p === "d")).toBe(1);
  });
  it("tells a seller how many, and never who", async () => {
    await mine("mia", { do: "wish", wish: { id: "w-mia", areas: ["taby"], rooms: 3 } });
    await mine("mia", { do: "wish", wish: { id: "w-mia2", areas: ["taby"] } });
    await mine("bo", { do: "wish", wish: { id: "w-bo", areas: ["vaxholm"] } });
    await mine("sara", { do: "wish", wish: { id: "w-sara", areas: ["taby"] } });
    const own = await openOwn(db, "sara");
    expect(own.sales).toMatchObject([{ id: "HOME1", buyers: 1 }]);
    expect(JSON.stringify(own)).not.toMatch(/mia/);
    for (const text of ["select portal.buyers_like('{}', '{}')", "select portal.suits('{}', '{}')"]) for (const role of ["portal_person", "portal_studio", "portal_door", "anon"] as Role[]) await refused(role, "mia", text);
    expect(await as("portal_person", "sara", "select portal.sale_numbers('HOME2') as n")).toEqual([{ n: null }]);
    expect(await as("portal_person", "mia", "select portal.sale_numbers('HOME1') as n")).toEqual([{ n: null }]);
  });
});

describe("the seller's own view", () => {
  it("counts the interest the same in the database as in the domain, and leaves out what visitors wrote to Adam", async () => {
    for (const who of ["mia", "bo"]) await mine(who, { do: "sign-up", id: `v-${who}`, listingId: "HOME1", viewingId: "V1", start: soon(-DAY) });
    await adam({ do: "check-in", visitId: "v-mia", here: true });
    await mine("mia", { do: "feedback", visitId: "v-mia", interest: "yes", text: "bara till Adam" });
    await mine("mia", { do: "plan", plan: { saved: ["HOME1"], places: [] } });
    await mine("bo", { do: "ask", id: "q-bo", kind: "question", text: "Hur är taket?", listingId: "HOME1" });
    await countView(db, "HOME1", "one");
    await countView(db, "HOME1", "one", "mia");
    await countView(db, "HOME1", "one", "sara");
    await countView(db, "HOME1", "one", "adam");
    await countView(db, "NONE", "one");
    const own = await openOwn(db, "sara");
    const staff = await openCircle(db, "adam");
    const { views, ...counted } = own.sales[0]!;
    expect(views).toEqual({ all: 2, week: 2 });
    expect(counted).toMatchObject({ saved: 1, questions: 1, days: [{ signed: 2, came: 1, yes: 1, maybe: 0, no: 0 }] });
    // The plans are the clients' own, so the Studio does not see them. Everything else is the same.
    const domain = saleNumbers({ ...staff, plans: [{ id: "mia", saved: ["HOME1"], places: [] }] }, "HOME1", likenessOf({ municipality: "Täby", roomCount: 3, livingArea: 72, price: 3_000_000, monthlyFee: 4000, elevator: false, balcony: true, patio: undefined }));
    expect(domain).toEqual(counted);
    expect(staff.sales.find((s) => s.id === "HOME1")).toEqual(own.sales[0]);
    expect(JSON.stringify(own)).not.toMatch(/bara till Adam|Hur är taket|Test mia|Test bo/);
    expect((await openCircle(db, "hjalp")).sales).toEqual([]);
  });
  it("shows the steps of the own home, where the seller ticks off their own and nothing else", async () => {
    await adam({ do: "steps", steps: [{ id: "s-adam", listingId: "HOME1", what: "Fotografering", who: "adam", on: "2027-01-12" }, { id: "s-sara", listingId: "HOME1", what: "Lämna nycklar", who: "seller" }, { id: "s-stig", listingId: "HOME2", what: "Annat", who: "seller" }] });
    await adam({ do: "update", update: { id: "u1", listingId: "HOME1", text: "Fint på visningen", day: "2027-01-10" } });
    const after = await mine("sara", { do: "step", id: "s-sara", done: true });
    expect(after.steps.map((s) => [s.id, s.on, !!s.doneAt])).toEqual([["s-adam", "2027-01-12", false], ["s-sara", undefined, true]]);
    expect(after.updates).toMatchObject([{ text: "Fint på visningen", day: "2027-01-10" }]);
    await expect(mine("sara", { do: "step", id: "s-adam", done: true })).rejects.toThrow("id");
    await expect(mine("sara", { do: "step", id: "s-stig", done: true })).rejects.toThrow("id");
    expect(await as("portal_person", "sara", "update portal.sale_steps set done_at = now() where id in ('s-adam', 's-stig') returning 1")).toEqual([]);
    await refused("portal_person", "sara", "update portal.sale_steps set what = 'x'");
    await refused("portal_person", "sara", "insert into portal.sale_updates (id, listing_id, text) values ('x', 'HOME1', 'x')");
    await refused("portal_studio", "adam", "update portal.sale_updates set text = 'x'");
    expect((await openCircle(db, "adam")).messages.filter((m) => m.kind === "sale").map((m) => m.personId)).toEqual(["sara"]);
    for (const who of ["mia", "stig"]) expect(JSON.stringify(await openOwn(db, who)), who).not.toMatch(/Fotografering|Fint på visningen/);
    expect(await as("portal_person", "mia", "select * from portal.sale_steps")).toEqual([]);
  });
  it("lets only the seller say yes to the words, and only to the ones on the page", async () => {
    const words = textToAsk(records(library)[0]!.home);
    await expect(adam({ do: "ask-text", id: "t0", listingId: "HOME1", words: { ...words, headline: "Något annat" } })).rejects.toThrow("command.words");
    await adam({ do: "ask-text", id: "t1", listingId: "HOME1", words });
    const yes = { do: "text" as const, id: "a1", requestId: "t1", says: "yes" as const, name: "Sara", text: "Jag har läst", version: "1" };
    await expect(mine("stig", yes)).rejects.toThrow("requestId");
    await expect(mine("sara", { ...yes, says: "changes" })).rejects.toThrow("note");
    const after = await mine("sara", yes);
    expect(after.textRequests[0]!.words).toEqual(words);
    expect(after.textAnswers).toMatchObject([{ says: "yes", personId: "sara" }]);
    await refused("portal_person", "stig", "insert into portal.text_answers (id, request_id, user_id, name, says, text, version) values ('x', 't1', 'stig', 'x', 'yes', 'x', '1')");
    await refused("portal_person", "sara", "update portal.text_answers set says = 'changes'");
    await refused("portal_studio", "adam", "insert into portal.text_answers (id, request_id, name, says, text, version) values ('x', 't1', 'x', 'yes', 'x', '1')");
    expect(await as("portal_person", "stig", "select * from portal.text_requests")).toEqual([]);
    await expect(db.own("delete from portal.text_requests")).rejects.toThrow("added to but not changed");
  });
});

describe("a presentation before the first meeting", () => {
  it("is Adam's alone until he sends it, and then opens with its own key", async () => {
    await adam({ do: "intake", intake, contact: contact("rut") });
    expect((await openOwn(db, "rut")).intakes).toEqual([]);
    expect(await as("portal_person", "rut", "select id from portal.intakes")).toEqual([]);
    codes.rut = newCode();
    const sent = await adam({ do: "send-intake", id: "in1", key: { id: "k-rut", hash: await hashCode(codes.rut) } });
    expect(sent.intakes[0]!.sentAt).toBeDefined();
    expect(await peekKey(db, codes.rut)).toMatchObject({ door: "open", opens: "presentation" });
    expect((await useKey(db, codes.rut, "test")).status).toBe("open");
    await adam({ do: "intake-outcome", id: "in1", outcome: "lost" });
    const own = await openOwn(db, "rut");
    expect(own.intakes).toMatchObject([{ id: "in1", address: "Provgatan 1", greeting: "Hej", buyers: 2 }]);
    expect(own.intakes[0]).not.toHaveProperty("outcome");
    await refused("portal_person", "rut", "select outcome from portal.intakes");
    expect((await mine("rut", { do: "opened", id: "in1" })).intakes[0]!.openedAt).toBeDefined();
    await refused("portal_person", "rut", "update portal.intakes set intake = '{}'");
    for (const who of ["mia", "sara"]) expect((await openOwn(db, who)).intakes).toEqual([]);
    expect(await as("portal_person", "mia", "select portal.intake_buyers('in1') as n")).toEqual([{ n: null }]);
    expect((await openCircle(db, "hjalp")).intakes).toEqual([]);
    await refused("portal_studio", "hjalp", "insert into portal.intakes (id, user_id, intake) values ('x', 'mia', '{}')");
    await expect(adam({ do: "drop-intake", id: "in1" })).rejects.toThrow("id");
  });
  it("shows the homes that are out, without their inner documents", async () => {
    const { homes } = await db.as("portal_person", (q) => readPortalAs(q, "sv"), "rut");
    expect(homes.map((h) => [h.id, !!h.locked, h.documents.length])).toEqual([["HOME1", false, 0], ["HOME2", false, 0]]);
    expect(await openDocument(db, "HOME1-inner", "rut")).toBeUndefined();
    expect(await openDocument(db, "HOME1-inner", "mia")).toBeDefined();
  });
  it("takes a picture only as it is shown on the portal, and keeps Adam's own for the one it is meant for", async () => {
    const kept = await adam({ do: "intake", intake: { ...intake, ideas: [{ id: "i1", words: "Så här", from: { home: "HOME1", picture: "HOME1-p" } }] } });
    expect(kept.intakes[0]!.ideas[0]!.shown).toMatchObject({ address: "HOME1", picture: { id: "HOME1-p", path: "x" } });
    await expect(adam({ do: "intake", intake: { ...intake, ideas: [{ id: "i1", words: "Så här", from: { home: "HOME1", picture: "HOME2-p" } }] } })).rejects.toThrow("intake.ideas");
    const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: "red" } }).png().toBuffer();
    const { file } = await addIntakePicture(db, files, "adam", "rut", png);
    expect(await openPersonFile(db, files, file, "rut", false)).toMatchObject({ type: "image/webp" });
    expect(await openPersonFile(db, files, file, "adam", true)).toBeDefined();
    expect(await openPersonFile(db, files, file, "mia", false)).toBeUndefined();
    await expect(addIntakePicture(db, files, "hjalp", "rut", png)).rejects.toThrow(/row-level security/);
  });
});

describe("a book of value", () => {
  const book = { id: "b1", address: "Min gata 2", area: "taby" as const, money: { bought: 1_234_567, loan: 765_432 } };
  it("belongs to its owner, and the Studio only learns that it is there", async () => {
    await mine("rut", { do: "book", book });
    const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: "red" } }).png().toBuffer();
    const file = await addReceipt(db, files, "rut", png);
    const pdf = await addReceipt(db, files, "rut", new TextEncoder().encode("%PDF-1.7 prov"));
    expect([file.type, pdf.type]).toEqual(["image/webp", "application/pdf"]);
    await mine("rut", { do: "event", event: { id: "e1", bookId: "b1", what: "Nytt kök", on: "2025-05-01", note: "hemlig anteckning", pictures: [] } });
    await mine("rut", { do: "receipt", receipt: { id: "r1", bookId: "b1", eventId: "e1", what: "Kylskåp", amount: 12_345, on: "2025-05-02", kind: "new", file } });
    await mine("rut", { do: "receipt", receipt: { id: "r2", bookId: "b1", what: "Målning", amount: 5_000, on: "2025-06-02", kind: "repair", file: pdf } });
    await mine("rut", { do: "reminder", reminder: { id: "m1", bookId: "b1", what: "Rensa ventilation", on: "2026-01-01", every: 12 } });
    const own = await openOwn(db, "rut");
    expect(own).toMatchObject({ books: [{ address: "Min gata 2", money: { bought: 1_234_567 } }], bookEvents: [{ what: "Nytt kök" }], receipts: [{ id: "r1", eventId: "e1", amount: 12_345 }, { id: "r2" }], reminders: [{ on: "2026-01-01", every: 12 }] });
    const staff = await openCircle(db, "adam");
    expect(staff.people.find((p) => p.id === "rut")!.book).toBe(true);
    expect(staff.people.find((p) => p.id === "mia")!.book).toBeUndefined();
    expect(JSON.stringify(staff)).not.toMatch(/Min gata|Nytt kök|Kylskåp|ventilation|1234567/);
    for (const table of ["receipts", "home_reminders"]) await refused("portal_studio", "adam", `select * from portal.${table}`);
    await refused("portal_studio", "adam", "select money from portal.homes");
    expect(await openPersonFile(db, files, file.file, "adam", true)).toBeUndefined();
    expect(await openPersonFile(db, files, pdf.file, "mia", false)).toBeUndefined();
  });
  it.each(["homes", "home_events", "receipts", "home_reminders"])("gives nobody else a row in %s", async (table) => {
    expect(await as("portal_person", "rut", `select id from portal.${table}`)).not.toEqual([]);
    for (const who of ["mia", undefined]) {
      expect(await as("portal_person", who, `select * from portal.${table}`)).toEqual([]);
      expect(await as("portal_person", who, `delete from portal.${table} returning 1`)).toEqual([]);
    }
    for (const role of ["anon", "portal_door", "portal_importer"] as Role[]) await refused(role, "rut", `select * from portal.${table}`);
  });
  it("cannot be written in by someone else, or moved into someone else's", async () => {
    await mine("mia", { do: "book", book: { id: "b-mia", address: "Annan gata 3" } });
    await expect(mine("mia", { do: "event", event: { id: "e-x", bookId: "b1", what: "x", on: "2025-01-01", pictures: [] } })).rejects.toThrow("bookId");
    await expect(as("portal_person", "mia", "insert into portal.home_events (id, home_id, user_id, event) values ('x', 'b1', 'mia', '{}')")).rejects.toThrow(/foreign key/);
    await refused("portal_person", "mia", "insert into portal.home_events (id, home_id, user_id, event) values ('x', 'b1', 'rut', '{}')");
    await refused("portal_person", "mia", "update portal.homes set user_id = 'rut' where id = 'b-mia'");
  });
  it("shared, shows the home and what has been done, never what it cost", async () => {
    await mine("rut", { do: "share-book", id: "b1", yes: true });
    const staff = await openCircle(db, "adam");
    expect(staff.books).toMatchObject([{ address: "Min gata 2", area: "taby" }]);
    expect(staff.bookEvents).toMatchObject([{ what: "Nytt kök", pictures: [] }]);
    expect(JSON.stringify(staff)).not.toMatch(/Kylskåp|ventilation|1234567|765432|Annan gata/);
    expect((await openCircle(db, "hjalp")).books).toEqual([]);
    await mine("rut", { do: "share-book", id: "b1", yes: false });
    expect((await openCircle(db, "adam")).books).toEqual([]);
  });
  it("reminds its owner once, without telling Adam of what", async () => {
    await expect(as("portal_studio", "hjalp", "select portal.remind()")).rejects.toThrow("permission denied");
    expect(await remind(db, "adam")).toBe(1);
    expect(await remind(db, "adam")).toBe(0);
    const { messages } = await openCircle(db, "adam");
    expect(messages.filter((m) => m.kind === "reminder")).toMatchObject([{ personId: "rut", to: "rut@example.test" }]);
    expect(JSON.stringify(messages)).not.toMatch(/ventilation/);
    const after = await mine("rut", { do: "reminder-done", id: "m1" });
    expect(after.reminders[0]!.on > new Date().toISOString().slice(0, 10)).toBe(true);
    expect(after.reminders[0]!.toldAt).toBeUndefined();
  });
  it("throws a receipt away for real when it is taken out", async () => {
    const [receipt] = (await openOwn(db, "rut")).receipts;
    await mine("rut", { do: "drop-receipt", id: receipt!.id });
    expect(await openPersonFile(db, files, receipt!.file!.file, "rut", false)).toBeUndefined();
    const { rows } = await db.pg.query("select id from portal.person_files where id = $1", [receipt!.file!.file]);
    expect(rows).toEqual([]);
    expect(await as("portal_person", "mia", "select portal.drop_files(array(select id::text from portal.person_files))")).toEqual([]);
  });
});

describe("the morning letter and a passed-on link", () => {
  it("is left once a day, and only when Adam has asked for it", async () => {
    expect(await postLetter(db, "adam", "adam@example.test", () => "God morgon")).toBe(false);
    await adam({ do: "rules", rules: { morning: true } });
    expect(await postLetter(db, "adam", "adam@example.test", (c) => `God morgon ${c.intakes.length}`)).toBe(true);
    expect(await postLetter(db, "adam", "adam@example.test", () => "igen")).toBe(false);
    expect((await openCircle(db, "adam")).messages.filter((m) => m.kind === "morning")).toMatchObject([{ personId: "adam", text: "God morgon 1" }]);
    expect((await openCircle(db, "hjalp")).messages).toEqual([]);
  });
  it("tells Adam through whom a request came", async () => {
    await mine("mia", { do: "tip", code: "abcdefgh12" });
    await sendForm(db, { kind: "valuation", name: "Vän", contact: "van@example.test", marketingConsent: false, via: "abcdefgh12" }, "tip");
    const circle = await openCircle(db, "adam");
    const via = circle.applications.at(-1)!.via;
    expect(circle.people.find((p) => p.tip === via)!.id).toBe("mia");
  });
});

describe("being forgotten", () => {
  it("takes the book, the presentation and the files along, and leaves the seller's answer about the words", async () => {
    const [receipt] = (await openOwn(db, "rut")).receipts;
    const removed: string[] = [];
    await forgetPerson(db, "rut", "rut", { remove: async (p: string) => void removed.push(p) } as never);
    expect(removed.some((p) => p.includes(receipt!.file!.file))).toBe(true);
    for (const table of ["intakes", "homes", "home_events", "receipts", "home_reminders"]) {
      const { rows } = await db.pg.query(`select 1 from portal.${table} where user_id = 'rut'`);
      expect(rows, table).toEqual([]);
    }
    await forgetPerson(db, "sara", "sara");
    expect((await openCircle(db, "adam")).textAnswers).toMatchObject([{ id: "a1", name: "Sara", says: "yes" }]);
  });
});
