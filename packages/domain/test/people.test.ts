import { describe, expect, it } from "vitest";
import {
  applyClient, applyStaff, clearDue, deskTasks, emptyCircle, hashCode, isCode, keyState, mayReadDocument, mayReadHome, newCode, onlyFor, openKey, readClientCommand, readGuest, readStaffCommand, shorten, tryKey,
  type Circle, type Home, type Person, type StaffCommand,
} from "../src/index";

const NOW = "2026-12-28T10:00:00.000Z";
const at = (minutes: number) => new Date(Date.parse(NOW) + minutes * 60_000).toISOString();
const DAY = 24 * 60;
const hash = (c: string) => c.repeat(64);
const notices = { room: [], answer: [], viewing: [], preview: [] };
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: `Test ${id}`, language: "sv", state: "active", roles: ["member"], homes: [], notices, createdAt: NOW, ...more });
const start = (...people: Person[]): Circle => ({ ...emptyCircle(), people: [person("adam", { roles: ["owner"] }), ...people] });
const adam = (c: Circle, command: StaffCommand, now = NOW) => applyStaff(c, command, "adam", now);
const contact = { name: "Anna Prov", email: "anna@example.test", language: "sv" as const };
const invited = () => adam(start(), { do: "invite", id: "anna", contact, role: "member", homes: ["H1"], greeting: "Välkommen", key: { id: "k1", hash: hash("a") } });

describe("a key", () => {
  it("is a long code of which only the hash is kept", async () => {
    const code = newCode();
    expect(isCode(code)).toBe(true);
    expect(newCode()).not.toBe(code);
    expect(await hashCode(code)).toMatch(/^[0-9a-f]{64}$/);
    expect(isCode(code.toUpperCase())).toBe(false);
  });
  it("opens the account of the one it was made for, stays whole when only looked at, and is spent after a day", () => {
    const c = invited();
    const key = c.keys[0]!;
    expect(tryKey(c, key, NOW)).toBe("open");
    const { circle, personId } = openKey(c, key, NOW);
    expect(personId).toBe("anna");
    expect(keyState(circle, "anna", NOW).state).toBe("used");
    expect(tryKey(circle, circle.keys[0], at(60))).toBe("open");
    expect(tryKey(circle, circle.keys[0], at(DAY + 1))).toBe("spent");
    expect(tryKey(c, key, at(31 * DAY))).toBe("expired");
  });
  it("is spent when Adam makes a new one, and shut while the client is paused", () => {
    const c = adam(invited(), { do: "key", personId: "anna", key: { id: "k2", hash: hash("b") } });
    expect(c.keys.map((k) => tryKey(c, k, NOW))).toEqual(["spent", "open"]);
    const paused = adam(c, { do: "state", id: "anna", state: "paused" });
    expect(tryKey(paused, paused.keys[1], NOW)).toBe("paused");
  });
  it("from a viewing gives a new guest the home and nothing else, even with a number that is known", () => {
    const c = adam(start(person("anna", { phone: "070-123 45 67" })), { do: "viewing-key", listingId: "H1", viewingId: "V1", until: at(120), key: { id: "k", hash: hash("c"), code: "kod" } });
    const key = c.keys[0]!;
    expect(tryKey(c, key, NOW)).toBe("ask-name");
    expect(() => openKey(c, key, NOW)).toThrow("ask-name");
    const { circle, personId, visit } = openKey(c, key, NOW, undefined, { name: " Bo ", contact: "0701234567", language: "sv", marketing: false });
    expect(personId).not.toBe("anna");
    expect(circle.people.at(-1)).toMatchObject({ name: "Bo", roles: ["viewing"], homes: [{ id: "H1", as: "viewing" }] });
    expect(circle.people.at(-1)!.marketingAt).toBeUndefined();
    expect(visit).toMatchObject({ listingId: "H1", viewingId: "V1", checkedInAt: NOW });
    const again = openKey(circle, key, at(5), personId);
    expect(again.circle.visits).toHaveLength(1);
    expect(again.visit!.checkedInAt).toBe(NOW);
    expect(openKey(c, key, NOW, "anna").personId).toBe("anna");
  });
});

describe("who sees what", () => {
  const c: Circle = {
    ...start(person("m"), person("g", { roles: ["viewing"], homes: [{ id: "H1", as: "viewing" }] }), person("s", { roles: ["seller"], homes: [{ id: "H2", as: "seller" }] }), person("p", { state: "paused" })),
    previews: [{ id: "x", listingId: "H2", from: at(-10), until: at(10), chosen: [], consentId: "c" }],
  };
  const sees = (id: string | undefined, home: string, open: boolean, now = NOW) => mayReadHome(c, c.people.find((p) => p.id === id), { id: home, open }, now);
  it("lets each in to their own homes only", () => {
    expect([sees(undefined, "H1", true), sees("p", "H1", true), sees("m", "H1", true), sees("g", "H1", true), sees("g", "H3", true), sees("s", "H1", true), sees("s", "H2", false), sees("adam", "H2", false)]).toEqual([false, false, true, true, false, false, true, true]);
  });
  it("lets members in early, but only while the preview lasts", () => {
    expect([sees("m", "H2", false), sees("g", "H2", false), sees("m", "H2", false, at(11)), sees("m", "H2", false, at(-11))]).toEqual([true, false, false, false]);
  });
  it("holds back documents by level", () => {
    const by = (id: string) => (["public", "viewing-guest", "member", "buyer"] as const).filter((l) => mayReadDocument(c.people.find((p) => p.id === id), "H1", l));
    expect([by("nobody"), by("g"), by("m"), by("adam")]).toEqual([["public"], ["public", "viewing-guest"], ["public", "viewing-guest", "member"], ["public", "viewing-guest", "member", "buyer"]]);
  });
  it("gives a client nothing of Adam's notes or of others", () => {
    const full: Circle = {
      ...c,
      cards: [{ id: "m", note: "hemligt" }],
      visits: [{ id: "v1", personId: "m", listingId: "H1", createdAt: NOW }, { id: "v2", personId: "g", listingId: "H1", createdAt: NOW }],
      observations: [{ id: "v1", note: "hemligt" }],
      applications: [{ id: "a", kind: "access", name: "hemligt", contact: "x", marketing: false, at: NOW }],
      previews: [{ ...c.previews[0]!, chosen: ["m", "g"] }],
    };
    const mine = onlyFor(full, "m", NOW);
    expect(mine.people.map((p) => p.id)).toEqual(["m"]);
    expect(mine.visits.map((v) => v.id)).toEqual(["v1"]);
    expect(JSON.stringify(mine)).not.toMatch(/hemligt|"g"/);
  });
  it("shortens a home but never hides its price, its fee or its energy class", () => {
    const picture = (id: string) => ({ id, path: id, widths: [1], width: 1, height: 1, blur: "", alt: id });
    const home = { id: "H1", price: 1, monthlyFee: 2, operatingCost: 3, energyClass: "C", mandatoryExtras: [{ label: "x", monthly: 1 }], description: ["ett", "två"], areaTexts: [{ kind: "about", text: "x" }], heating: "x", association: { name: "Brf" }, plan: picture("plan"), surroundings: [picture("s")], documents: [{ id: "d1", kind: "description", access: "public" }, { id: "d2", kind: "statutes", access: "viewing-guest" }], walk: [1, 2, 3, 4].map((n) => ({ id: `r${n}`, label: "x", pictures: [picture(`${n}a`), picture(`${n}b`)] })) } as unknown as Home;
    const s = shorten(home);
    expect(s).toMatchObject({ price: 1, monthlyFee: 2, operatingCost: 3, energyClass: "C", mandatoryExtras: home.mandatoryExtras, description: ["ett"], areaTexts: [], locked: { pictures: 6, plan: true, documents: ["statutes"] } });
    expect(s.walk).toHaveLength(3);
    expect(JSON.stringify(s)).not.toMatch(/"plan"\s*:\s*\{|Brf|1b/);
  });
});

describe("Adam and his assistant", () => {
  const helper = person("h", { roles: ["assistant"], parts: ["clients"] });
  const by = (c: Circle, command: StaffCommand) => () => applyStaff(c, command, "h", NOW);
  it("lets the assistant do what Adam has switched on, and never remove anyone", () => {
    const c = { ...start(helper, person("anna"), person("h2", { roles: ["assistant"], parts: [] })), rules: { preview: { days: 7 } } };
    expect(by(c, { do: "state", id: "anna", state: "paused" })).not.toThrow();
    expect(by(c, { do: "state", id: "anna", state: "leaving" })).toThrow("owner");
    expect(by(c, { do: "viewing-key", listingId: "H1", until: at(9), key: { id: "k", hash: hash("d"), code: "x" } })).toThrow("staff");
    expect(by(c, { do: "invite", id: "x", contact, role: "assistant", homes: [], key: { id: "k", hash: hash("d") } })).toThrow("owner");
    expect(by(c, { do: "person", id: "anna", contact, roles: ["assistant"], homes: [], parts: ["homes"] })).toThrow("owner");
    for (const id of ["adam", "h2"]) expect(by(c, { do: "key", personId: id, key: { id: "k", hash: hash("d") } })).toThrow("owner");
    expect(by(c, { do: "rules", rules: {} })).toThrow("owner");
    expect(() => applyStaff(c, { do: "card", card: { id: "anna" } }, "anna", NOW)).toThrow("staff");
  });
  it("brings back a removed client within ten minutes and forgets them after that", () => {
    const c = adam({ ...invited(), cards: [{ id: "anna", note: "x" }], consents: [{ id: "c", listingId: "H", personId: "anna", name: "Anna", says: "yes", how: "portal", text: "t", version: "1", at: NOW }] }, { do: "state", id: "anna", state: "leaving" });
    expect(clearDue(c, at(9)).people).toHaveLength(2);
    expect(adam(c, { do: "state", id: "anna", state: "active" }).people[1]).not.toHaveProperty("leavingAt");
    const gone = clearDue(c, at(11));
    expect(gone).toMatchObject({ people: [{ id: "adam" }], cards: [], rooms: [], keys: [], messages: [] });
    expect(gone.consents[0]).toMatchObject({ name: "Anna" });
    expect(gone.consents[0]).not.toHaveProperty("personId");
  });
  it("clears by age only when a time has been decided", () => {
    const c = start(person("old", { roles: ["viewing"], createdAt: "2024-01-01T00:00:00Z" }));
    expect(clearDue(c, NOW)).toBe(c);
    expect(clearDue({ ...c, rules: { keep: { viewing: 12 } } }, NOW).people).toHaveLength(1);
  });
  it("tells the client in the way they have chosen, and otherwise not at all", () => {
    const c = invited();
    expect(c.messages).toEqual([]);
    const room = adam(c, { do: "room", room: { id: "anna", homes: [{ id: "H1", addedAt: NOW }, { id: "H2", comment: "Kolla ljuset", addedAt: NOW }] } });
    expect(room.messages).toMatchObject([{ kind: "room", channel: "email", to: "anna@example.test", listingId: "H2" }]);
    const quiet = applyClient(c, "anna", { do: "settings", name: "Anna", language: "sv", notices, marketing: false }, () => true, NOW);
    expect(adam(quiet, { do: "room", room: { id: "anna", homes: [{ id: "H2", addedAt: NOW }] } }).messages).toEqual([]);
  });
});

describe("a preview", () => {
  const preview = { id: "p", listingId: "H2", from: NOW, until: at(5 * DAY), chosen: [] };
  const seller = person("s", { roles: ["seller"], homes: [{ id: "H2", as: "seller" }] });
  const yes = { do: "consent", id: "c1", listingId: "H2", says: "yes", name: "Sara", text: "Jag vet att färre ser bostaden.", version: "1" } as const;
  it("needs the rules, then the seller's written yes, and never runs longer than the rules say", () => {
    let c = start(seller, person("m", { email: "m@example.test", notices: { ...notices, preview: ["email"] } }));
    expect(() => adam(c, { do: "preview", preview })).toThrow("rules.preview");
    c = adam(c, { do: "rules", rules: { preview: { days: 7 } } });
    expect(() => adam(c, { do: "preview", preview })).toThrow("consent");
    c = applyClient(c, "s", yes, () => false, NOW);
    expect(() => adam(c, { do: "preview", preview: { ...preview, until: at(8 * DAY) } })).toThrow("preview.until");
    const on = adam(c, { do: "preview", preview });
    expect(on.previews[0]).toMatchObject({ consentId: "c1" });
    expect(on.messages).toMatchObject([{ kind: "preview", personId: "m", listingId: "H2" }]);
    expect(deskTasks(on, at(6 * DAY), () => true)).toMatchObject([{ kind: "preview-over" }]);
    const no = applyClient(c, "s", { ...yes, id: "c2", says: "no" }, () => false, at(1));
    expect(() => adam(no, { do: "preview", preview })).toThrow("consent");
  });
  it("takes a yes only from the one who sells the home", () => {
    expect(() => applyClient(start(person("m")), "m", yes, () => true, NOW)).toThrow("listingId");
  });
});

describe("the client's own part", () => {
  const c: Circle = { ...start(person("a"), person("b")), visits: [{ id: "v", personId: "b", listingId: "H1", createdAt: NOW, checkedInAt: NOW }] };
  it("is never someone else's visit", () => {
    expect(() => applyClient(c, "a", { do: "diary", visitId: "v", checks: [], pictures: [] }, () => true, NOW)).toThrow("visitId");
    expect(() => applyClient(c, "a", { do: "feedback", visitId: "v", interest: "yes" }, () => true, NOW)).toThrow("visitId");
    expect(applyClient(c, "b", { do: "diary", visitId: "v", notes: "Fint", checks: ["light"], pictures: [] }, () => true, NOW).diaries).toHaveLength(1);
  });
  it("signs up once for a viewing, and only for a home the client may see", () => {
    const up = { do: "sign-up", id: "n", listingId: "H1", viewingId: "V1" } as const;
    const once = applyClient(c, "a", up, () => true, NOW);
    expect(applyClient(once, "a", { ...up, id: "n2" }, () => true, NOW).visits).toHaveLength(2);
    expect(() => applyClient(c, "a", up, () => false, NOW)).toThrow("listingId");
  });
});

describe("what comes over the network", () => {
  it("is refused when anything in it is unknown", () => {
    expect(() => readStaffCommand({ do: "state", id: "a", state: "gone" })).toThrow("command.state");
    expect(() => readStaffCommand({ do: "person", id: "a", contact, roles: ["owner"], homes: [] })).toThrow("command.roles");
    expect(() => readStaffCommand({ do: "toString" })).toThrow("do");
    expect(() => readClientCommand({ do: "diary", visitId: "v", checks: [], pictures: [], personId: "b" })).toThrow("command.personId");
    expect(() => readClientCommand({ do: "ask", id: "q", kind: "question", text: "  " })).toThrow("command.text");
    expect(() => readGuest({ name: "Bo", contact: "inte en adress", language: "sv", marketing: false }, "guest")).toThrow("guest.contact");
    expect(readGuest({ name: "Bo", contact: "Bo@Example.test", language: "sv", marketing: false }, "guest").contact).toBe("bo@example.test");
  });
});
