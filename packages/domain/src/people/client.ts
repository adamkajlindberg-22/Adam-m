import { fail, flag, id, InputError, isRecord, list, number, object, oneOf, text, type Reader } from "../library/read";
import type { Lead } from "../leads/gateway";
import { newId } from "./code";
import { mayReadHome } from "./rights";
import { isPhone, KEY_HOURS_AFTER_USE, newPerson, NO_NOTICES, readChecks, readEmail, readFile, readPhone } from "./staff";
import { CHANNELS, NOTICES, type Circle, type ClientQuestion, type Diary, type Feedback, type Key, type Notices, type Person, type SellerConsent, type Visit } from "./types";

/** All that a signed-in client can do. Everything is about themselves, and the database holds them to that. */
export type ClientCommand =
  | { do: "diary"; visitId: string; notes?: string; checks: Diary["checks"]; pictures: Diary["pictures"] }
  | { do: "sign-up"; id: string; listingId: string; viewingId: string; start?: string }
  | { do: "cancel"; visitId: string }
  | { do: "feedback"; visitId: string; interest: Feedback["interest"]; text?: string }
  | { do: "ask"; id: string; listingId?: string; kind: ClientQuestion["kind"]; text: string }
  | { do: "settings"; name: string; email?: string; phone?: string; language: Person["language"]; notices: Notices; marketing: boolean }
  | { do: "consent"; id: string; listingId: string; says: SellerConsent["says"]; name: string; text: string; version: string };

const put = <T extends { id: string }>(all: T[], one: T): T[] => (all.some((x) => x.id === one.id) ? all.map((x) => (x.id === one.id ? one : x)) : [...all, one]);

/** `open` says which homes are out for everyone, since the circle knows nothing about homes. */
export function applyClient(circle: Circle, me: string, command: ClientCommand, open: (listingId: string) => boolean, now: string): Circle {
  const person = circle.people.find((p) => p.id === me);
  if (person?.state !== "active") return fail("person");
  const visitOf = (visitId: string): Visit => circle.visits.find((v) => v.id === visitId && v.personId === me) ?? fail("visitId");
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
    case "ask":
      return { ...circle, questions: [...circle.questions, { id: command.id, personId: me, ...(command.listingId ? { listingId: command.listingId } : {}), kind: command.kind, text: command.text, at: now }] };
    case "settings": {
      const { do: _d, marketing, ...told } = command;
      const { email: _e, phone: _p, marketingAt, ...rest } = person;
      return { ...circle, people: put(circle.people, { ...rest, ...told, ...(marketing ? { marketingAt: marketingAt ?? now } : {}) }) };
    }
    case "consent": {
      if (!person.homes.some((h) => h.id === command.listingId && h.as === "seller")) fail("listingId");
      const { do: _d, ...answer } = command;
      return { ...circle, consents: [...circle.consents, { ...answer, personId: me, how: "portal", at: now }] };
    }
  }
}

export type Door = "open" | "ask-name" | "unknown" | "spent" | "expired" | "paused";
/** What a key does right now, without using it. A link that only is looked at, by a mail program for instance, stays whole. */
export function tryKey(circle: Circle, key: Key | undefined, now: string, signedIn?: string): Door {
  if (!key) return "unknown";
  if (key.revokedAt) return "spent";
  if (key.expiresAt <= now) return "expired";
  if (key.usedAt && (key.kind === "signin" || (key.kind === "personal" && Date.parse(now) - Date.parse(key.usedAt) > KEY_HOURS_AFTER_USE * 3_600_000))) return "spent";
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
    { id: newId(), kind: lead.kind, name: lead.name.trim(), contact: lead.contact.trim(), ...(lead.message?.trim() ? { message: lead.message.trim() } : {}), ...(lead.listingId ? { listingId: lead.listingId } : {}), marketing: lead.marketingConsent, at: now },
  ],
});

const filled =
  (max: number): Reader<string> =>
  (v, p) =>
    text(max)(v, p).trim() || fail(p);
const label = text(300);
const channels = list(oneOf(...CHANNELS), 2);
const COMMANDS: { [K in ClientCommand["do"]]: Reader<unknown> } = {
  diary: object({ do: label, visitId: id, notes: text(10_000), checks: readChecks, pictures: list(object({ file: readFile, width: number(1, 1e5), height: number(1, 1e5) }, ["file", "width", "height"]), 40) }, ["visitId", "checks", "pictures"]),
  "sign-up": object({ do: label, id, listingId: id, viewingId: label, start: label }, ["id", "listingId", "viewingId"]),
  cancel: object({ do: label, visitId: id }, ["visitId"]),
  feedback: object({ do: label, visitId: id, interest: oneOf("yes", "maybe", "no"), text: text(4000) }, ["visitId", "interest"]),
  ask: object({ do: label, id, listingId: id, kind: oneOf("question", "viewing"), text: filled(4000) }, ["id", "kind", "text"]),
  settings: object({ do: label, name: filled(120), email: readEmail, phone: readPhone, language: oneOf("sv", "en"), notices: object(Object.fromEntries(NOTICES.map((n) => [n, channels])) as Record<keyof Notices, typeof channels>, [...NOTICES]), marketing: flag }, ["name", "language", "notices", "marketing"]),
  consent: object({ do: label, id, listingId: id, says: oneOf("yes", "no"), name: filled(120), text: text(4000), version: label }, ["id", "listingId", "says", "name", "text", "version"]),
};
export function readClientCommand(body: unknown): ClientCommand {
  const input = isRecord(body) ? body : fail("body");
  const read = typeof input.do === "string" && Object.hasOwn(COMMANDS, input.do) ? COMMANDS[input.do as ClientCommand["do"]] : undefined;
  if (!read) throw new InputError("do");
  return read(input, "command") as ClientCommand;
}
const contact: Reader<string> = (v, p) => (typeof v === "string" && isPhone(v) ? v.trim() : readEmail(v, p));
export const readGuest: Reader<Guest> = object({ name: filled(120), contact, language: oneOf("sv", "en"), marketing: flag }, ["name", "contact", "language", "marketing"]);
export const readLead: Reader<Lead> = object({ kind: oneOf("access", "valuation", "viewing", "question"), name: filled(120), contact, message: text(4000), listingId: id, viewingId: label, marketingConsent: flag }, ["kind", "name", "contact", "marketingConsent"]);
export { NO_NOTICES };
