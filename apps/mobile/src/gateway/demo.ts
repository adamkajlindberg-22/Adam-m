import { addTurn, applyClient, applyLead, applyStaff, clearDue, emptyCircle, hashCode, isCode, likenessOf, newId, NO_NOTICES, onlyFor, openKey, portalFor, saleNumbers, shortPortal, textToAsk, tryKey, type Circle, type Home, type Person, type Picture, type Portal, type StaffCommand } from "@ljuset/domain";
import type { Locale } from "@ljuset/i18n";
import { at } from "../phone/files";
import { DEMO_CODES } from "./demo-codes";
import { AppError, type Gateway, type KeyPage } from "./gateway";

declare global {
  // Put there by the page that opens the demo.
  var PORTAL: Record<Locale, Portal> | undefined;
  /** The address of the folder it lies in, since the one in the browser changes. */
  var APP_AT: string | undefined;
}
const { key: DEMO_KEY, viewing: DEMO_VIEWING } = DEMO_CODES;
const ADAM = "adam";
const KIM = "kim";
const PICTURES = "bilder1";
/** The first few pictures of a home, for the seller to say yes to. */
const asked = (h: Home): Picture[] => [h.hero, ...h.walk.flatMap((r) => r.pictures)].filter((p, i, all) => all.findIndex((q) => q.id === p.id) === i).slice(0, 5);
const now = () => new Date().toISOString();
const inDays = (days: number, hour = 12) => {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

let world: Promise<{ circle: Circle; all: Record<Locale, Portal>; codes: Record<string, string> }> | undefined;
/** A small circle where everything there is to see has something in it. Nobody in it exists. */
const made = () =>
  (world ??= (async () => {
    const all = globalThis.PORTAL!;
    const homes = all.sv.homes;
    const [first, second, third] = [homes[0]!, homes[1] ?? homes[0]!, homes[2] ?? homes[0]!];
    const codes: Record<string, string> = { [DEMO_KEY]: await hashCode(DEMO_KEY), [DEMO_VIEWING]: await hashCode(DEMO_VIEWING) };
    const adam: Person = { id: ADAM, name: "Adam Lindberg", language: "sv", state: "active", roles: ["owner"], homes: [], notices: NO_NOTICES, createdAt: now() };
    const contact = { name: "Kim Exempel", email: "kim@example.com", language: "sv" } as const;
    const key = { id: "nyckel", hash: codes[DEMO_KEY]!, expiresAt: inDays(300) };
    const robin = { name: "Robin Exempel", email: "robin@example.com", language: "sv" } as const;
    const greeting = "Hej Kim! Här är de två bostäderna vi pratade om. Säg till vilken du vill se först.";
    const steps: StaffCommand[] = [
      { do: "invite", id: KIM, contact, role: "member", homes: [first.id, second.id], key: { id: "forsta", hash: await hashCode("forsta") } },
      { do: "invite", id: "robin", contact: robin, role: "member", homes: [third.id], key: { id: "robin", hash: await hashCode("robin") } },
      { do: "person", id: KIM, contact, roles: ["member", "seller"], homes: [{ id: third.id, as: "seller" }] },
      { do: "room", room: { id: KIM, greeting, homes: [{ id: first.id, comment: "Den här har ljuset du letar efter.", addedAt: now() }, { id: second.id, addedAt: now() }] } },
      { do: "steps", steps: [{ id: "steg1", listingId: third.id, what: "Göra i ordning inför fotograferingen", who: "seller", on: inDays(3).slice(0, 10) }, { id: "steg2", listingId: third.id, what: "Fotografering", who: "adam", on: inDays(5).slice(0, 10) }] },
      { do: "ask-pictures", id: PICTURES, listingId: third.id, pictures: asked(third).map(({ id, alt }) => ({ id, alt })) },
      { do: "ask-text", id: "text1", listingId: third.id, words: textToAsk(third) },
      { do: "update", update: { id: "ord1", listingId: third.id, text: "Fotografen är bokad. Jag kommer förbi dagen innan och hjälper till." } },
      { do: "viewing-key", key: { id: "hallen", hash: codes[DEMO_VIEWING]!, code: DEMO_VIEWING }, listingId: second.id, until: inDays(300) },
      {
        do: "intake",
        intake: {
          id: "intag", personId: KIM, address: "Provgatan 1", area: "taby", position: { lat: 59.444, lng: 18.069 }, rooms: 3, livingArea: 78, floor: 2, builtYear: 1998, elevator: true, outdoor: true,
          greeting: "Hej Kim! Så här tänker jag om ditt hem. Vi går igenom det tillsammans när vi ses.", meeting: inDays(4, 16), ideas: [{ id: "ide1", words: "Vi börjar i vardagsrummet, när solen står i väster." }],
          steps: [{ what: "Vi ses hemma hos dig" }, { what: "Fotografering", when: "Veckan efter" }, { what: "Annonsen går ut" }, { what: "Visningar" }], quotes: [], example: first.id, without: [],
        },
      },
      { do: "send-intake", id: "intag", key: { id: "intag", hash: await hashCode("intag") } },
      // A new key takes the place of the old ones, so the one to try comes last.
      { do: "key", personId: KIM, key, greeting },
    ];
    let circle = steps.reduce((c, s) => applyStaff(c, s, ADAM, now()), { ...emptyCircle(), people: [adam] });
    // They were at a viewing the day before yesterday.
    circle = { ...circle, visits: [{ id: "besok", personId: KIM, listingId: first.id, start: inDays(-2), createdAt: inDays(-4), checkedInAt: inDays(-2) }, { id: "besok2", personId: "robin", listingId: third.id, start: inDays(-3), createdAt: inDays(-4), checkedInAt: inDays(-3) }] };
    const everything = () => true;
    circle = applyClient(circle, KIM, { do: "ask", id: "fraga1", kind: "question", listingId: first.id, text: "Går det att få se tvättstugan också?" }, everything, inDays(-1));
    circle = applyStaff(circle, { do: "answer", id: "fraga1", text: "Javisst, vi går ner dit tillsammans på visningen." }, ADAM, now());
    circle = applyClient(circle, "robin", { do: "plan", plan: { saved: [third.id], numbers: {}, places: [] } }, everything, now());
    circle = applyClient(circle, "robin", { do: "wish", wish: { id: "robins", areas: [] } }, everything, now());
    circle = applyClient(circle, "robin", { do: "feedback", visitId: "besok2", interest: "maybe" }, everything, now());
    return { circle: { ...circle, keys: circle.keys.map((k) => ({ ...k, ...(k.id === "nyckel" ? { again: true } : {}) })) }, all, codes };
  })());
const open = async () => new Set((await made()).all.sv.homes.map((h) => h.id));
let who: string | undefined;
const change = async (work: (c: Circle, seen: Set<string>) => Circle) => {
  const w = await made();
  w.circle = work(w.circle, await open());
  return mine();
};
async function mine(): Promise<Circle> {
  const { circle, all } = await made();
  if (!who || !circle.people.some((p) => p.id === who)) throw new AppError("closed");
  const own = onlyFor(circle, who, now(), (id) => {
    const home = all.sv.homes.find((h) => h.id === id);
    return home && saleNumbers(circle, id, likenessOf({ ...home, roomCount: home.roomCount }));
  });
  return { ...own, pictureRequests: own.pictureRequests.map((r) => ({ ...r, views: asked(all.sv.homes.find((h) => h.id === r.listingId)!).map(({ id, alt: _a, altered: _l, caption: _c, ...picture }) => ({ id, picture })) })) };
}
const seenBy = async (locale: Locale) => {
  const { circle, all } = await made();
  return portalFor(circle, circle.people.find((p) => p.id === who), withViewing(all[locale]), await open(), now());
};
/** The made-up viewing that the made-up client can sign up for. Real viewings are never made up on the portal. */
const withViewing = (portal: Portal): Portal => ({
  ...portal,
  homes: portal.homes.map((h, i): Home => (i > 1 ? h : { ...h, viewings: [...h.viewings.filter((v) => v.start && v.start > now()), { id: `prov-${i}`, start: inDays(2 + i, 11), end: inDays(2 + i, 12), bookable: true, note: "Påhittad visning, bara i testversionen" }] })),
});
const later = <T>(value: T) => new Promise<T>((done) => setTimeout(() => done(value), 250));

export const demoGateway: Gateway = {
  as: (word) => void (who = word),
  portal: async (locale, all) => (all && who ? seenBy(locale) : shortPortal(withViewing((await made()).all[locale]))),
  me: mine,
  send: (command) => change((c, seen) => applyClient(c, who!, command, (id) => seen.has(id), now())).then(later),
  upload: async (file) => later(file.uri),
  async look(code, locale): Promise<KeyPage> {
    const { circle, all, codes } = await made();
    const key = circle.keys.find((k) => k.hash === (isCode(code) ? codes[code] : ""));
    const door = tryKey(circle, key, now(), who);
    const homes = all[locale].homes;
    const home = homes.find((h) => h.id === key?.listingId);
    const seen = home ?? homes[0]!;
    return {
      code,
      door,
      ...(key ? { kind: key.kind } : {}),
      ...(door === "open" ? { name: circle.people.find((p) => p.id === (key?.personId ?? who))?.name, greeting: key?.greeting } : {}),
      behind: { picture: seen.hero, focus: seen.heroFocus },
      ...(home ? { home: { slug: home.slug, address: home.address } } : {}),
    };
  },
  async useKey(code, guest) {
    const w = await made();
    const key = w.circle.keys.find((k) => k.hash === w.codes[code]);
    const door = tryKey(w.circle, key, now(), who);
    if (!key || (door !== "open" && !(door === "ask-name" && guest))) return { status: door };
    const opened = openKey(w.circle, key, now(), who, guest);
    w.circle = opened.circle;
    return later({ status: "open", staff: false, word: opened.personId });
  },
  askForLink: () => later("sent" as const),
  sendForm: async (lead) => {
    const w = await made();
    w.circle = applyLead(w.circle, lead, now());
    return later("not-sent" as const);
  },
  saw: () => {},
  askState: async () => "off",
  async ask(asked, tell, signal) {
    const { converse, shelfFor } = await import("@ljuset/concierge");
    const w = await made();
    const talk = w.circle.talks.find((t) => t.id === asked.talkId);
    const answer = await converse({
      question: asked.question,
      talk: (talk?.turns ?? []).map((t) => ({ question: t.question, answer: t.answer.text, listingId: t.answer.listingId })),
      shelf: shelfFor({ portal: await seenBy(asked.locale), locale: asked.locale, here: asked.here ?? talk?.listingId, today: now().slice(0, 10), pages: async () => [] }),
      tell,
      signal,
    });
    const turn = { id: newId(), question: asked.question, answer, at: now() };
    if (who) w.circle = addTurn(w.circle, who, asked.talkId, turn);
    return { turn, state: "off" };
  },
  picture: (path, width) => `${globalThis.APP_AT ?? "./"}media/${path}-${width}.webp`,
  file: (id) => ({ uri: at(id) }),
  page: (path) => path,
  exportAll: async () => JSON.stringify(await mine(), null, 2),
  leave: async () => {},
  removeAll: async () => {
    const w = await made();
    w.circle = clearDue({ ...w.circle, people: w.circle.people.map((p) => (p.id === who ? { ...p, state: "leaving", leavingAt: new Date(0).toISOString() } : p)) }, now());
  },
  keepPhone: async () => {},
  dropPhone: async () => {},
};
