import { addTurn, applyClient, applyLead, clearDue, hashCode, isCode, likenessOf, newId, onlyFor, openKey, portalFor, saleNumbers, shortPortal, tryKey, type Circle, type Home, type Portal } from "@ljuset/domain";
import { demoCircle, picturesToAsk } from "@ljuset/domain/demo";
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
const now = () => new Date().toISOString();
const inDays = (days: number, hour = 12) => {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

let world: Promise<{ circle: Circle; all: Record<Locale, Portal>; codes: Record<string, string> }> | undefined;
/** Everyone and everything the demo remembers, for as long as the page is open. */
const made = () =>
  (world ??= (async () => {
    const all = globalThis.PORTAL!;
    const codes = { [DEMO_KEY]: await hashCode(DEMO_KEY), [DEMO_VIEWING]: await hashCode(DEMO_VIEWING) };
    return { circle: await demoCircle(all.sv.homes, { key: DEMO_KEY, viewing: DEMO_VIEWING }), all, codes };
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
  return { ...own, pictureRequests: own.pictureRequests.map((r) => ({ ...r, views: picturesToAsk(all.sv.homes.find((h) => h.id === r.listingId)!).map(({ id, alt: _a, altered: _l, caption: _c, ...picture }) => ({ id, picture })) })) };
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
