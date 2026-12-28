import { describe, expect, it } from "vitest";
import {
  applyClient, applyCommand, applyStaff, approvalOf, askedViews, emptyCircle, emptyLibrary, forget, mayAskAbout, onlyFor, pictureAnswers, picturesToAsk, readClientCommand, readStaffCommand, records, settleAnswer,
  type Circle, type ClientCommand, type Library, type Listing, type Person, type StaffCommand, type StoredPicture,
} from "../src/index";

const NOW = "2026-12-28T10:00:00.000Z";
const at = (minutes: number) => new Date(Date.parse(NOW) + minutes * 60_000).toISOString();
const picture = (path: string): StoredPicture => ({ path, widths: [480], width: 3, height: 2, blur: "" });
const listing: Listing = {
  id: "H", slug: "h", sourceUrl: "", status: "coming", address: "Provgatan 1", highlights: [], description: [], areaTexts: [], documents: [], viewings: [],
  media: [["a", "Köket"], ["b", "Hallen"], ["c", ""]].map(([id, caption], order) => ({ id: id!, sourceUrl: "", order, kind: "photo" as const, ...(caption ? { caption } : {}) })),
};
const version = (id: string, of: string, more: object = {}) => ({ id, of, base: `${of}.jpg`, recipe: {}, by: "adam", at: NOW, label: { sv: "väggen har en annan färg", en: "the wall has another colour", ai: false }, ...more });
const library: Library = {
  ...emptyLibrary(),
  stores: [{ source: "maklarringen.se", syncedAt: NOW, listings: [{ listing, firstSeen: NOW, lastSeen: NOW }] }],
  media: { ...Object.fromEntries(["a", "b", "c"].map((id) => [id, picture(`${id}.jpg`)])), v1: picture("v1"), v2: picture("v2"), t: picture("t"), old: picture("old") },
  versions: { v1: version("v1", "a"), v2: version("v2", "b"), t: version("t", "c", { test: true }), old: version("old", "c", { base: "earlier.jpg" }) },
  edits: [{ id: "H", hero: "b", rooms: [{ id: "k", label: "Kök", media: ["a"] }], versions: { a: "v1" }, waiting: { b: "v2" }, altered: { c: { what: "himlen är utbytt" } } }],
};
const record = (l = library) => records(l)[0]!;
const person = (id: string, homes: Person["homes"] = [], more: Partial<Person> = {}): Person => ({ id, name: id, email: `${id}@example.test`, language: "sv", state: "active", roles: ["seller"], homes, notices: { room: [], answer: [], viewing: [], preview: [], match: [] }, createdAt: NOW, ...more });
const start: Circle = { ...emptyCircle(), people: [person("adam", [], { roles: ["owner"] }), person("sara", [{ id: "H", as: "seller" }]), person("mia", [{ id: "H", as: "viewing" }], { roles: ["viewing"] }), person("hjalp", [], { roles: ["assistant"], parts: ["clients"] })] };
const ask = (id = "q1", pictures = picturesToAsk(library, record())): StaffCommand => ({ do: "ask-pictures", id, listingId: "H", pictures });
const asked = applyStaff(start, ask(), "adam", NOW);
const reply = (more: Partial<ClientCommand & { do: "pictures" }> = {}): ClientCommand => ({ do: "pictures", id: "s1", requestId: "q1", says: "yes", name: "Sara Prov", notes: {}, text: "Jag har sett bilderna.", version: "1", ...more });
const say = (c: Circle, who: string, command: ClientCommand, now = at(5)) => applyClient(c, who, command, () => true, now);

describe("asking the seller about the pictures", () => {
  it("shows every picture as it will look, the opening one first", () => {
    expect(picturesToAsk(library, record())).toEqual([
      { id: "b", version: "v2", alt: "Hallen" },
      { id: "a", version: "v1", alt: "Köket" },
      { id: "c", what: "himlen är utbytt" },
    ]);
  });
  it("never shows a test, an outdated version or another home's picture", () => {
    expect(mayAskAbout(library, record(), picturesToAsk(library, record()))).toBe(true);
    for (const wrong of [{ id: "c", version: "t" }, { id: "c", version: "old" }, { id: "a", version: "v2" }, { id: "x" }]) expect(mayAskAbout(library, record(), [wrong]), JSON.stringify(wrong)).toBe(false);
    expect(mayAskAbout(library, record(), [])).toBe(false);
    expect(mayAskAbout(library, undefined, [{ id: "a" }])).toBe(false);
  });
  it("gives the label and the original with every altered picture", () => {
    const views = askedViews(library, asked.pictureRequests[0]!);
    expect(views[0]).toMatchObject({ id: "b", version: "v2", picture: { path: "v2" }, original: { path: "b.jpg" }, label: { ai: false } });
    expect(views[2]).toEqual({ id: "c", picture: library.media.c });
  });
  it("is for those who work with the homes, and tells the sellers and nobody else", () => {
    expect(() => applyStaff(start, ask(), "hjalp", NOW)).toThrow("staff");
    expect(asked.messages).toMatchObject([{ personId: "sara", kind: "pictures", listingId: "H" }]);
    expect(() => applyStaff(asked, ask(), "adam", NOW)).toThrow("id");
  });
});

describe("the seller's answer", () => {
  it("can only come from the seller, about the latest question", () => {
    expect(() => say(asked, "mia", reply())).toThrow("requestId");
    expect(() => say(asked, "adam", reply())).toThrow("requestId");
    const twice = applyStaff(asked, ask("q2"), "adam", at(1));
    expect(() => say(twice, "sara", reply())).toThrow("requestId");
    expect(say(twice, "sara", reply({ requestId: "q2" })).pictureAnswers).toMatchObject([{ personId: "sara", says: "yes", at: at(5) }]);
  });
  it("is a yes without wishes or wishes about pictures that were asked about", () => {
    expect(() => say(asked, "sara", reply({ notes: { a: "Ta bort väskan" } }))).toThrow("notes");
    expect(() => say(asked, "sara", reply({ says: "changes" }))).toThrow("notes");
    expect(() => say(asked, "sara", reply({ says: "changes", notes: { x: "Någon annans", a: "  " } }))).toThrow("notes");
    expect(say(asked, "sara", reply({ says: "changes", notes: { x: "Någon annans", a: " Ta bort väskan " } })).pictureAnswers[0]!.notes).toEqual({ a: "Ta bort väskan" });
  });
  it("covers the pictures that were asked about and no others", () => {
    const yes = say(asked, "sara", reply());
    const worked = { ...library, edits: [{ ...library.edits[0]!, versions: {} }] };
    expect(approvalOf(yes, "H", picturesToAsk(library, record()))).toMatchObject({ answer: { id: "s1" }, since: [] });
    expect(approvalOf(yes, "H", picturesToAsk(worked, record(worked)))!.since).toEqual(["a"]);
    expect(approvalOf(yes, "OTHER", [])).toBeUndefined();
  });
  it("waits on Adam's desk until he has taken care of it, and puts the approved versions on the page", () => {
    const yes = say(asked, "sara", reply());
    expect(pictureAnswers(asked, library)).toEqual([]);
    expect(pictureAnswers(yes, library)).toMatchObject([{ kind: "pictures", listingId: "H", answer: { id: "s1" } }]);
    const edit = settleAnswer(library.edits[0]!, yes.pictureRequests[0]!, yes.pictureAnswers[0]!);
    expect(edit).toMatchObject({ versions: { a: "v1", b: "v2" }, seenAnswer: "s1" });
    expect(edit.waiting).toBeUndefined();
    expect(pictureAnswers(yes, applyCommand(library, { do: "edit", edit }, NOW))).toEqual([]);
  });
  it("changes nothing on the page when the seller wants something else, or when Adam has worked on after asking", () => {
    const no = say(asked, "sara", reply({ says: "changes", notes: { b: "För mörk" } }));
    expect(settleAnswer(library.edits[0]!, no.pictureRequests[0]!, no.pictureAnswers[0]!)).toMatchObject({ versions: { a: "v1" }, waiting: { b: "v2" } });
    const yes = say(asked, "sara", reply());
    expect(settleAnswer({ ...library.edits[0]!, waiting: { b: "v3" } }, yes.pictureRequests[0]!, yes.pictureAnswers[0]!)).toMatchObject({ versions: { a: "v1" }, waiting: { b: "v3" } });
  });
  it("is seen by the seller only, and stays without a name to tie it to when the account goes", () => {
    const yes = say(asked, "sara", reply());
    expect(onlyFor(yes, "sara", NOW).pictureAnswers).toHaveLength(1);
    expect(onlyFor(yes, "mia", NOW)).toMatchObject({ pictureRequests: [], pictureAnswers: [] });
    expect(forget(yes, "sara").pictureAnswers[0]).not.toHaveProperty("personId");
    expect(forget(yes, "sara").pictureAnswers[0]).toMatchObject({ name: "Sara Prov" });
  });
});

describe("from the network", () => {
  it("only what is expected gets through", () => {
    expect(readStaffCommand(ask())).toEqual(ask());
    expect(() => readStaffCommand({ ...ask(), pictures: [{ version: "v1" }] })).toThrow("pictures");
    expect(readClientCommand(reply({ says: "changes", notes: { a: "Ljusare" } }))).toMatchObject({ notes: { a: "Ljusare" } });
    expect(() => readClientCommand({ ...reply(), says: "maybe" })).toThrow("says");
    expect(() => readClientCommand({ ...reply(), notes: { a: { x: 1 } } })).toThrow("notes");
  });
  it("a version cannot wait in place of another picture", () => {
    const edit = { ...library.edits[0]!, waiting: { a: "v2" } };
    expect(() => applyCommand(library, { do: "edit", edit }, NOW)).toThrow("edit.waiting");
  });
});
