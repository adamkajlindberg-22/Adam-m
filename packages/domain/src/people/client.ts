import { fail, filled, flag, id, InputError, isRecord, list, map, number, object, oneOf, readFile, text, type Reader } from "../library/read";
import { AREA_KEYS } from "../areas/near";
import type { Lead } from "../leads/gateway";
import { lastRequest } from "../pictures/approval";
import { applyBook, BOOK_COMMANDS, type BookCommand } from "./book";
import { newId } from "./code";
import { newPerson } from "./person";
import { mayReadHome } from "./rights";
import { lastTextRequest } from "./sale";
import { isPhone, KEY_HOURS_AFTER_USE, readChecks, readEmail, readPhone } from "./staff";
import { CHANNELS, NOTICES, type Circle, type ClientQuestion, type Diary, type Feedback, type Key, type Notices, type Person, type PictureAnswer, type Plan, type SellerConsent, type TalkTurn, type TextAnswer, type Visit, type Wish } from "./types";

/** All that a signed-in client can do. Everything is about themselves, and the database holds them to that. */
export type ClientCommand =
  | BookCommand
  | { do: "diary"; visitId: string; notes?: string; checks: Diary["checks"]; pictures: Diary["pictures"] }
  | { do: "sign-up"; id: string; listingId: string; viewingId: string; start?: string }
  | { do: "cancel"; visitId: string }
  | { do: "feedback"; visitId: string; interest: Feedback["interest"]; text?: string }
  /** With `talkId` the talk with the concierge goes along, and Adam can read it from then on. */
  | { do: "ask"; id: string; listingId?: string; kind: ClientQuestion["kind"]; text: string; talkId?: string }
  | { do: "wish"; wish: Omit<Wish, "personId" | "createdAt"> }
  | { do: "drop-wish"; id: string }
  | { do: "plan"; plan: Omit<Plan, "id"> }
  | { do: "ai"; yes: boolean }
  /** One talk, or all of them. */
  | { do: "forget-talk"; id?: string }
  | { do: "settings"; name: string; email?: string; phone?: string; language: Person["language"]; notices: Notices; marketing: boolean }
  | { do: "consent"; id: string; listingId: string; says: SellerConsent["says"]; name: string; text: string; version: string }
  /** Yes to all the pictures, or what should be changed in some of them. */
  | { do: "pictures"; id: string; requestId: string; says: PictureAnswer["says"]; name: string; notes: Record<string, string>; text: string; version: string }
  /** Yes to the words, or what should be put in another way. */
  | { do: "text"; id: string; requestId: string; says: TextAnswer["says"]; name: string; note?: string; text: string; version: string }
  /** Ticks off something Adam has asked the seller to do. */
  | { do: "step"; id: string; done: boolean }
  /** The presentation has been opened for the first time. */
  | { do: "opened"; id: string }
  /** The end of a link to pass on to a friend. */
  | { do: "tip"; code: string };

const put = <T extends { id: string }>(all: T[], one: T): T[] => (all.some((x) => x.id === one.id) ? all.map((x) => (x.id === one.id ? one : x)) : [...all, one]);

/** `open` says which homes are out for everyone, since the circle knows nothing about homes. */
export function applyClient(circle: Circle, me: string, command: ClientCommand, open: (listingId: string) => boolean, now: string): Circle {
  const person = circle.people.find((p) => p.id === me);
  if (person?.state !== "active") return fail("person");
  const visitOf = (visitId: string): Visit => circle.visits.find((v) => v.id === visitId && v.personId === me) ?? fail("visitId");
  const sells = (listingId: string) => person.homes.some((h) => h.id === listingId && h.as === "seller");
  switch (command.do) {
    case "diary": {
      const visit = visitOf(command.visitId);
      const { notes, checks, pictures } = command;
      return { ...circle, diaries: put(circle.diaries, { id: visit.id, personId: me, ...(notes?.trim() ? { notes } : {}), checks, pictures }) };
    }
    case "sign-up": {
      if (!mayReadHome(circle, person, { id: command.listingId, open: open(command.listingId) }, now)) fail("listingId");
      const old = circle.visits.find((v) => v.personId === me && v.listingId === command.listingId && v.viewingId === command.viewingId);
      if (old) {
        const { cancelledAt: _c, ...again } = old;
        return { ...circle, visits: put(circle.visits, again) };
      }
      const { id: visitId, listingId, viewingId, start } = command;
      return { ...circle, visits: [...circle.visits, { id: visitId, personId: me, listingId, viewingId, ...(start ? { start } : {}), createdAt: now }] };
    }
    case "cancel": {
      const visit = visitOf(command.visitId);
      if (visit.checkedInAt) fail("visitId");
      return { ...circle, visits: put(circle.visits, { ...visit, cancelledAt: now }) };
    }
    case "feedback": {
      const visit = visitOf(command.visitId);
      if (!visit.checkedInAt) fail("visitId");
      return { ...circle, feedback: put(circle.feedback, { id: visit.id, personId: me, interest: command.interest, ...(command.text?.trim() ? { text: command.text } : {}), at: now }) };
    }
    case "ask": {
      // The app sends a thing again when the first answer was lost on the way. It is still one thing.
      if (circle.questions.some((q) => q.id === command.id)) return circle;
      const talks = command.talkId ? circle.talks.map((t) => (t.id === command.talkId && t.personId === me ? { ...t, sharedAt: now } : t)) : circle.talks;
      return { ...circle, talks, questions: [...circle.questions, { id: command.id, personId: me, ...(command.listingId ? { listingId: command.listingId } : {}), kind: command.kind, text: command.text, at: now }] };
    }
    case "wish": {
      const old = circle.wishes.find((w) => w.id === command.wish.id);
      if (old && old.personId !== me) fail("wish.id");
      if (!old && circle.wishes.length >= MOST_WISHES) fail("wish");
      return { ...circle, wishes: put(circle.wishes, { ...command.wish, personId: me, createdAt: old?.createdAt ?? now }) };
    }
    case "drop-wish":
      return { ...circle, wishes: circle.wishes.filter((w) => !(w.id === command.id && w.personId === me)) };
    case "plan":
      return { ...circle, plans: put(circle.plans, { ...command.plan, id: me }) };
    case "ai": {
      const { aiAt: _a, ...rest } = person;
      return { ...circle, people: put(circle.people, command.yes ? { ...rest, aiAt: person.aiAt ?? now } : rest) };
    }
    case "forget-talk":
      return { ...circle, talks: circle.talks.filter((t) => t.personId !== me || (command.id !== undefined && t.id !== command.id)) };
    case "settings": {
      const { do: _d, marketing, ...told } = command;
      const { email: _e, phone: _p, marketingAt, ...rest } = person;
      return { ...circle, people: put(circle.people, { ...rest, ...told, ...(marketing ? { marketingAt: marketingAt ?? now } : {}) }) };
    }
    case "consent": {
      if (!sells(command.listingId)) fail("listingId");
      if (circle.consents.some((c) => c.id === command.id)) return circle;
      const { do: _d, ...answer } = command;
      return { ...circle, consents: [...circle.consents, { ...answer, personId: me, how: "portal", at: now }] };
    }
    case "pictures": {
      const { do: _d, ...answer } = command;
      const request = circle.pictureRequests.find((r) => r.id === command.requestId) ?? fail("requestId");
      if (!sells(request.listingId)) fail("requestId");
      if (circle.pictureAnswers.some((a) => a.id === command.id)) return circle;
      // An answer to an old question would say yes to pictures that are not the ones that will be shown.
      if (lastRequest(circle, request.listingId)?.id !== request.id) fail("requestId");
      const asked = new Set(request.pictures.map((p) => p.id));
      const notes = Object.fromEntries(Object.entries(command.notes).flatMap(([id, t]) => (t.trim() && asked.has(id) ? [[id, t.trim()]] : [])));
      if ((command.says === "changes") !== Object.keys(notes).length > 0) fail("notes");
      return { ...circle, pictureAnswers: [...circle.pictureAnswers, { ...answer, notes, personId: me, at: now }] };
    }
    case "text": {
      const { do: _d, note, ...answer } = command;
      const request = circle.textRequests.find((r) => r.id === command.requestId) ?? fail("requestId");
      if (circle.textAnswers.some((a) => a.id === command.id)) return circle;
      if (!sells(request.listingId) || lastTextRequest(circle, request.listingId)?.id !== request.id) fail("requestId");
      if ((command.says === "changes") !== !!note?.trim()) fail("note");
      return { ...circle, textAnswers: [...circle.textAnswers, { ...answer, ...(note?.trim() ? { note: note.trim() } : {}), personId: me, at: now }] };
    }
    case "step": {
      const { doneAt, ...step } = circle.steps.find((s) => s.id === command.id) ?? fail("id");
      if (step.who !== "seller" || !sells(step.listingId)) fail("id");
      return { ...circle, steps: put(circle.steps, command.done ? { ...step, doneAt: doneAt ?? now } : step) };
    }
    case "opened": {
      const intake = circle.intakes.find((i) => i.id === command.id && i.personId === me && i.sentAt) ?? fail("id");
      return intake.openedAt ? circle : { ...circle, intakes: put(circle.intakes, { ...intake, openedAt: now }) };
    }
    case "tip":
      return person.tip ? circle : { ...circle, people: put(circle.people, { ...person, tip: command.code }) };
    default:
      return applyBook(circle, me, command, now);
  }
}

export const MOST_WISHES = 10;
/** Puts one more turn in a talk, or begins one. Only the portal's own code calls this, never a request from outside. */
export function addTurn(circle: Circle, me: string, talkId: string, turn: TalkTurn): Circle {
  const old = circle.talks.find((t) => t.id === talkId);
  if (old && old.personId !== me) return fail("talkId");
  const listingId = old?.listingId ?? turn.answer.listingId;
  return { ...circle, talks: put(circle.talks, { id: talkId, personId: me, ...(listingId ? { listingId } : {}), startedAt: old?.startedAt ?? turn.at, ...(old?.sharedAt ? { sharedAt: old.sharedAt } : {}), turns: [...(old?.turns ?? []), turn] }) };
}

export type Door = "open" | "ask-name" | "unknown" | "spent" | "expired" | "paused";
/** What a key does right now, without using it. A link that only is looked at, by a mail program for instance, stays whole. */
export function tryKey(circle: Circle, key: Key | undefined, now: string, signedIn?: string): Door {
  if (!key) return "unknown";
  if (key.revokedAt) return "spent";
  if (key.expiresAt <= now) return "expired";
  if (key.usedAt && !key.again && (key.kind === "signin" || (key.kind === "personal" && Date.parse(now) - Date.parse(key.usedAt) > KEY_HOURS_AFTER_USE * 3_600_000))) return "spent";
  if (key.kind === "viewing") return signedIn && circle.people.some((p) => p.id === signedIn && p.state === "active") ? "open" : "ask-name";
  const person = circle.people.find((p) => p.id === key.personId);
  return !person || person.state === "leaving" ? "unknown" : person.state === "paused" ? "paused" : "open";
}

export interface Guest {
  name: string;
  contact: string;
  language: Person["language"];
  marketing: boolean;
}
/**
 * Uses a key. A viewing's key gives a new guest an account of their own, or checks in whoever is signed in already.
 * A guest is never signed in as someone else because the telephone number is the same.
 */
export function openKey(circle: Circle, key: Key, now: string, signedIn?: string, guest?: Guest): { circle: Circle; personId: string; visit?: Visit } {
  const door = tryKey(circle, key, now, signedIn);
  if (door !== "open" && !(door === "ask-name" && guest)) return fail(door);
  const keys = put(circle.keys, { ...key, usedAt: key.usedAt ?? now });
  if (key.kind !== "viewing") return { circle: { ...circle, keys }, personId: key.personId! };

  const listingId = key.listingId!;
  let person = signedIn ? circle.people.find((p) => p.id === signedIn && p.state === "active") : undefined;
  if (!person) {
    const contact = guest!.contact.trim();
    const reach = isPhone(contact) ? { phone: contact } : { email: readEmail(contact, "contact") };
    person = { ...newPerson(newId(), { name: guest!.name.trim(), ...reach, language: guest!.language }, "viewing", now), ...(guest!.marketing ? { marketingAt: now } : {}) };
  }
  if (!person.homes.some((h) => h.id === listingId && h.as === "viewing")) person = { ...person, homes: [...person.homes, { id: listingId, as: "viewing" }] };
  if (!person.roles.length) person = { ...person, roles: ["viewing"] };
  const personId = person.id;
  const known = circle.visits.find((v) => v.personId === personId && v.listingId === listingId && v.viewingId === key.viewingId);
  const { cancelledAt: _c, ...kept } = known ?? { id: newId(), personId, listingId, ...(key.viewingId ? { viewingId: key.viewingId } : {}), createdAt: now };
  const visit: Visit = { ...kept, checkedInAt: kept.checkedInAt ?? now };
  return { circle: { ...circle, keys: circle.keys, people: put(circle.people, person), visits: put(circle.visits, visit) }, personId, visit };
}

/** A form from someone without an account. */
export const applyLead = (circle: Circle, lead: Lead, now: string): Circle => ({
  ...circle,
  applications: [
    ...circle.applications,
    { id: newId(), kind: lead.kind, name: lead.name.trim(), contact: lead.contact.trim(), ...(lead.message?.trim() ? { message: lead.message.trim() } : {}), ...(lead.listingId ? { listingId: lead.listingId } : {}), marketing: lead.marketingConsent, ...(lead.via ? { via: lead.via } : {}), at: now },
  ],
});

const label = text(300);
/** Short enough to stand in a link, and long enough that nobody lands on someone else's. */
const readTip: Reader<string> = (v, p) => (typeof v === "string" && /^[a-z0-9]{10}$/.test(v) ? v : fail(p));
const channels = list(oneOf(...CHANNELS), CHANNELS.length);
const COMMANDS: { [K in ClientCommand["do"]]: Reader<unknown> } = {
  diary: object({ do: label, visitId: id, notes: text(10_000), checks: readChecks, pictures: list(object({ file: readFile, width: number(1, 1e5), height: number(1, 1e5) }, ["file", "width", "height"]), 40) }, ["visitId", "checks", "pictures"]),
  "sign-up": object({ do: label, id, listingId: id, viewingId: label, start: label }, ["id", "listingId", "viewingId"]),
  cancel: object({ do: label, visitId: id }, ["visitId"]),
  feedback: object({ do: label, visitId: id, interest: oneOf("yes", "maybe", "no"), text: text(4000) }, ["visitId", "interest"]),
  ask: object({ do: label, id, listingId: id, kind: oneOf("question", "viewing", "valuation"), text: filled(4000), talkId: id }, ["id", "kind", "text"]),
  wish: object({ do: label, wish: object({ id, areas: list(oneOf(...AREA_KEYS), 5), rooms: number(1, 20), livingArea: number(1, 1000), price: number(1, 1e9), fee: number(1, 1e6), elevator: flag, outdoor: flag }, ["id", "areas"]) }, ["wish"]),
  "drop-wish": object({ do: label, id }, ["id"]),
  plan: object({ do: label, plan: object({ saved: list(id, 60), numbers: object({ down: number(0, 1e9), interest: number(0, 30), buyers: number(1, 4) }, []), places: list(object({ name: filled(80), lat: number(-90, 90), lng: number(-180, 180) }, ["name", "lat", "lng"]), 5) }, ["saved", "places"]) }, ["plan"]),
  ai: object({ do: label, yes: flag }, ["yes"]),
  "forget-talk": object({ do: label, id }, []),
  settings: object({ do: label, name: filled(120), email: readEmail, phone: readPhone, language: oneOf("sv", "en"), notices: object(Object.fromEntries(NOTICES.map((n) => [n, channels])) as Record<keyof Notices, typeof channels>, [...NOTICES]), marketing: flag }, ["name", "language", "notices", "marketing"]),
  consent: object({ do: label, id, listingId: id, says: oneOf("yes", "no"), name: filled(120), text: text(4000), version: label }, ["id", "listingId", "says", "name", "text", "version"]),
  ...BOOK_COMMANDS,
  text: object({ do: label, id, requestId: id, says: oneOf("yes", "changes"), name: filled(120), note: text(4000), text: text(4000), version: label }, ["id", "requestId", "says", "name", "text", "version"]),
  step: object({ do: label, id, done: flag }, ["id", "done"]),
  opened: object({ do: label, id }, ["id"]),
  tip: object({ do: label, code: readTip }, ["code"]),
  pictures: object({ do: label, id, requestId: id, says: oneOf("yes", "changes"), name: filled(120), notes: map(text(1000), 200), text: text(4000), version: label }, ["id", "requestId", "says", "name", "notes", "text", "version"]),
};
export function readClientCommand(body: unknown): ClientCommand {
  const input = isRecord(body) ? body : fail("body");
  const read = typeof input.do === "string" && Object.hasOwn(COMMANDS, input.do) ? COMMANDS[input.do as ClientCommand["do"]] : undefined;
  if (!read) throw new InputError("do");
  return read(input, "command") as ClientCommand;
}
const contact: Reader<string> = (v, p) => (typeof v === "string" && isPhone(v) ? v.trim() : readEmail(v, p));
export const readGuest: Reader<Guest> = object({ name: filled(120), contact, language: oneOf("sv", "en"), marketing: flag }, ["name", "contact", "language", "marketing"]);
export const readLead: Reader<Lead> = object({ kind: oneOf("access", "valuation", "viewing", "question"), name: filled(120), contact, message: text(4000), listingId: id, viewingId: label, marketingConsent: flag, via: readTip }, ["kind", "name", "contact", "marketingConsent"]);
