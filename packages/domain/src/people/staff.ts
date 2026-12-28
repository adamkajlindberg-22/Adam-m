import { ACCESS_LEVELS, CHECKS, NOTICES, STAFF_PARTS, type Application, type Channel, type Circle, type ClientCard, type ClientRoom, type HomeLink, type Key, type Message, type MessageKind, type Observation, type Person, type Preview, type Role, type AskedText, type Intake, type Rules, type SaleStep, type SaleUpdate, type SellerConsent, type StaffPart, type Visit } from "./types";
import { fail, filled, flag, id, InputError, isRecord, list, number, object, oneOf, readDay, readFile, text, when, type Reader } from "../library/read";
import type { AskedPicture } from "../pictures/approval";
import { newId } from "./code";
import { keepIntake, readIntake, type IntakeDraft, type Look } from "./intake";
import { newPerson, noticesOf, usual, type Contact } from "./person";
import { isOwner, lastConsent, staffMay } from "./rights";

/** How long a personal key waits to be used, and how long it still opens once it has been. */
export const KEY_DAYS = 30;
export const KEY_HOURS_AFTER_USE = 24;
/** A removed client can be brought back this long. After that everything about them is gone. */
export const UNDO_MINUTES = 10;

type NewKey = Pick<Key, "id" | "hash">;

/** All that Adam and his assistant can do with people. The same function runs on the server and in the test link. */
export type StaffCommand =
  | { do: "invite"; id: string; contact: Contact; role: Exclude<Role, "owner">; home?: string; homes: string[]; parts?: StaffPart[]; greeting?: string; key: NewKey }
  | { do: "key"; personId: string; key: NewKey; greeting?: string }
  | { do: "person"; id: string; contact: Contact; roles: Role[]; homes: HomeLink[]; parts?: StaffPart[] }
  | { do: "state"; id: string; state: Person["state"] }
  | { do: "card"; card: ClientCard }
  | { do: "room"; room: ClientRoom }
  | { do: "viewing-key"; key: NewKey & { code: string }; listingId: string; viewingId?: string; until: string }
  | { do: "guest"; visit: Visit; contact: Contact }
  | { do: "check-in"; visitId: string; here: boolean }
  | { do: "observe"; observation: Observation }
  | { do: "follow-up"; visitId: string; text?: string }
  | { do: "answer"; id: string; text: string }
  | { do: "application"; id: string; handled: boolean }
  | { do: "rules"; rules: Rules }
  | { do: "consent"; consent: SellerConsent }
  /** Asks the sellers of a home to look through its pictures. */
  | { do: "ask-pictures"; id: string; listingId: string; pictures: AskedPicture[] }
  /** Asks them to read through its words. */
  | { do: "ask-text"; id: string; listingId: string; words: AskedText }
  /** Several at once, so that the usual plan goes in with one press. */
  | { do: "steps"; steps: Omit<SaleStep, "createdAt">[] }
  | { do: "drop-step"; id: string }
  | { do: "update"; update: Omit<SaleUpdate, "at"> }
  /** `contact` when it is for someone new. */
  | { do: "intake"; intake: IntakeDraft; contact?: Contact }
  | { do: "send-intake"; id: string; key: NewKey }
  | { do: "intake-outcome"; id: string; outcome?: Intake["outcome"] }
  | { do: "drop-intake"; id: string }
  | { do: "preview"; preview: Omit<Preview, "from" | "consentId" | "stoppedAt"> }
  | { do: "stop-preview"; id: string };

const DAY = 86_400_000;
const later = (now: string, ms: number) => new Date(Date.parse(now) + ms).toISOString();

const put = <T extends { id: string }>(all: T[], one: T): T[] => (all.some((x) => x.id === one.id) ? all.map((x) => (x.id === one.id ? one : x)) : [...all, one]);
const find = <T extends { id: string }>(all: T[], wanted: string, path: string): T => all.find((x) => x.id === wanted) ?? fail(path);

/** Leaves a message in the way the client has chosen. No choice, no message. */
export function tell(circle: Circle, personId: string, kind: MessageKind, now: string, more: Pick<Message, "listingId" | "text"> = {}): Circle {
  const p = circle.people.find((x) => x.id === personId);
  if (p?.state !== "active") return circle;
  // What someone has to answer or has asked for by hand comes whatever they have chosen to be told about.
  const notice = NOTICES.find((n) => n === kind);
  const reach = (channels: Channel[]) =>
    channels.flatMap((channel): Message[] => {
      const to = channel === "email" ? p.email : channel === "sms" ? p.phone : p.app ? "app" : undefined;
      return to ? [{ id: newId(), personId, kind, channel, to, at: now, ...more }] : [];
    });
  const wanted = notice ? noticesOf(p)[notice] : [...usual(p), "push" as const];
  // Someone who chose the app and no longer has it still wanted to know.
  const chosen = reach(wanted);
  const messages = chosen.length || !wanted.length ? chosen : reach(usual(p));
  return messages.length ? { ...circle, messages: [...circle.messages, ...messages] } : circle;
}

/** Tells everyone who sells a home. */
const tellSellers = (circle: Circle, listingId: string, kind: MessageKind, now: string) => circle.people.filter((p) => p.homes.some((h) => h.id === listingId && h.as === "seller")).reduce((c, p) => tell(c, p.id, kind, now, { listingId }), circle);

const spend = (keys: Key[], personId: string, now: string) => keys.map((k) => (k.personId === personId && k.kind !== "viewing" && !k.revokedAt && k.expiresAt > now ? { ...k, revokedAt: now } : k));

/** `look` finds pictures on the pages of the homes, which the circle knows nothing about. */
export function applyStaff(circle: Circle, command: StaffCommand, by: string, now: string, look?: Look): Circle {
  const me = circle.people.find((p) => p.id === by);
  const may = (part: StaffPart) => staffMay(me, part) || fail("staff");
  const mayAll = () => isOwner(me) || fail("owner");
  /** Only Adam decides over those who work in the Studio, and nobody over Adam. */
  const mayTouch = (p: Person | undefined, roles: Role[] = []) => {
    if (p?.roles.includes("owner") || roles.includes("owner")) fail("owner");
    if (p?.roles.includes("assistant") || roles.includes("assistant")) mayAll();
  };

  switch (command.do) {
    case "invite": {
      may("clients");
      mayTouch(undefined, [command.role]);
      if (circle.people.some((p) => p.id === command.id)) fail("id");
      const { role, home } = command;
      if (role === "seller" && !home) fail("home");
      const person: Person = {
        ...newPerson(command.id, command.contact, role, now),
        homes: home && role !== "assistant" ? [{ id: home, as: role === "seller" ? "seller" : "viewing" }] : [],
        ...(role === "assistant" ? { parts: command.parts ?? [] } : {}),
      };
      const room: ClientRoom = { id: person.id, homes: command.homes.map((h) => ({ id: h, addedAt: now })) };
      return applyStaff({ ...circle, people: [...circle.people, person], rooms: command.homes.length ? [...circle.rooms, room] : circle.rooms }, { do: "key", personId: person.id, key: command.key, greeting: command.greeting }, by, now);
    }
    case "key": {
      may("clients");
      const p = find(circle.people, command.personId, "personId");
      mayTouch(p);
      // Whoever only has a presentation to look at is led straight to it.
      const opens = p.roles.every((r) => r === "resident") && circle.intakes.some((i) => i.personId === p.id && i.sentAt) ? { opens: "presentation" as const } : {};
      const key: Key = { ...command.key, kind: "personal", personId: p.id, ...(command.greeting ? { greeting: command.greeting } : {}), ...opens, createdAt: now, expiresAt: later(now, KEY_DAYS * DAY) };
      return { ...circle, keys: [...spend(circle.keys, p.id, now), key] };
    }
    case "person": {
      may("clients");
      const p = find(circle.people, command.id, "id");
      mayTouch(p, command.roles);
      const { email: _e, phone: _p, parts: _a, ...rest } = p;
      const next: Person = { ...rest, ...command.contact, roles: command.roles, homes: command.homes, ...(command.roles.includes("assistant") ? { parts: command.parts ?? [] } : {}) };
      return { ...circle, people: put(circle.people, next) };
    }
    case "state": {
      may("clients");
      const p = find(circle.people, command.id, "id");
      mayTouch(p);
      // An assistant can pause a client but never remove one.
      if (command.state === "leaving" || p.state === "leaving") mayAll();
      const { leavingAt: _l, ...rest } = p;
      return { ...circle, people: put(circle.people, { ...rest, state: command.state, ...(command.state === "leaving" ? { leavingAt: now } : {}) }) };
    }
    case "card":
      may("clients");
      find(circle.people, command.card.id, "card.id");
      return { ...circle, cards: put(circle.cards, command.card) };
    case "room": {
      may("clients");
      const { room } = command;
      find(circle.people, room.id, "room.id");
      const before = circle.rooms.find((r) => r.id === room.id);
      const news = room.homes.filter((h) => !before?.homes.some((b) => b.id === h.id));
      const next = { ...circle, rooms: put(circle.rooms, { ...room, homes: room.homes.map((h) => ({ ...h, addedAt: before?.homes.find((b) => b.id === h.id)?.addedAt ?? now })) }) };
      return news.length ? tell(next, room.id, "room", now, { listingId: news[0]!.id }) : next;
    }
    case "viewing-key": {
      may("viewings");
      const { key, listingId, viewingId, until } = command;
      if (until <= now) fail("until");
      const old = circle.keys.map((k) => (k.kind === "viewing" && k.listingId === listingId && !k.revokedAt && k.expiresAt > now ? { ...k, revokedAt: now } : k));
      return { ...circle, keys: [...old, { ...key, kind: "viewing", listingId, ...(viewingId ? { viewingId } : {}), createdAt: now, expiresAt: until }] };
    }
    case "guest": {
      may("viewings");
      const { visit, contact } = command;
      if (circle.people.some((p) => p.id === visit.personId)) fail("visit.personId");
      const person: Person = { ...newPerson(visit.personId, contact, "viewing", now), homes: [{ id: visit.listingId, as: "viewing" }] };
      return { ...circle, people: [...circle.people, person], visits: [...circle.visits, { ...visit, createdAt: now, checkedInAt: now }] };
    }
    case "check-in": {
      may("viewings");
      const { checkedInAt: _c, ...visit } = find(circle.visits, command.visitId, "visitId");
      return { ...circle, visits: put(circle.visits, command.here ? { ...visit, checkedInAt: now } : visit) };
    }
    case "observe":
      may("viewings");
      find(circle.visits, command.observation.id, "observation.id");
      return { ...circle, observations: put(circle.observations, command.observation) };
    case "follow-up": {
      may("viewings");
      const visit = find(circle.visits, command.visitId, "visitId");
      const old = circle.observations.find((o) => o.id === visit.id) ?? { id: visit.id };
      const next = { ...circle, observations: put(circle.observations, { ...old, followedUpAt: now }) };
      return command.text ? tell(next, visit.personId, "followup", now, { listingId: visit.listingId, text: command.text }) : next;
    }
    case "answer": {
      may("clients");
      const q = find(circle.questions, command.id, "id");
      return tell({ ...circle, questions: put(circle.questions, { ...q, answer: command.text, answeredAt: now }) }, q.personId, "answer", now, q.listingId ? { listingId: q.listingId } : {});
    }
    case "application": {
      may("clients");
      const { handledAt: _h, ...a } = find(circle.applications, command.id, "id");
      return { ...circle, applications: put<Application>(circle.applications, command.handled ? { ...a, handledAt: now } : a) };
    }
    case "rules":
      mayAll();
      return { ...circle, rules: command.rules };
    case "consent":
      mayAll();
      return { ...circle, consents: [...circle.consents, { ...command.consent, how: "paper" }] };
    case "ask-pictures": {
      may("homes");
      const { id: requestId, listingId, pictures } = command;
      if (circle.pictureRequests.some((r) => r.id === requestId)) fail("id");
      if (!pictures.length) fail("pictures");
      return tellSellers({ ...circle, pictureRequests: [...circle.pictureRequests, { id: requestId, listingId, pictures, at: now }] }, listingId, "pictures", now);
    }
    case "ask-text": {
      may("homes");
      const { id: requestId, listingId, words: asked } = command;
      if (circle.textRequests.some((r) => r.id === requestId)) fail("id");
      return tellSellers({ ...circle, textRequests: [...circle.textRequests, { id: requestId, listingId, words: asked, at: now }] }, listingId, "text", now);
    }
    case "steps": {
      may("homes");
      // A step without a day stands where Adam put it, so those that come together are a moment apart.
      const steps = command.steps.map((s, i) => {
        const old = circle.steps.find((x) => x.id === s.id);
        return { ...s, ...(s.doneAt ? { doneAt: old?.doneAt ?? now } : {}), createdAt: old?.createdAt ?? later(now, i) };
      });
      return { ...circle, steps: steps.reduce(put, circle.steps) };
    }
    case "drop-step":
      may("homes");
      find(circle.steps, command.id, "id");
      return { ...circle, steps: circle.steps.filter((s) => s.id !== command.id) };
    case "update": {
      may("homes");
      if (circle.updates.some((u) => u.id === command.update.id)) fail("update.id");
      return tellSellers({ ...circle, updates: [...circle.updates, { ...command.update, at: now }] }, command.update.listingId, "sale", now);
    }
    case "intake": {
      may("clients");
      mayTouch(circle.people.find((p) => p.id === command.intake.personId));
      return keepIntake(circle, command.intake, command.contact, look, now);
    }
    case "send-intake": {
      const intake = find(circle.intakes, command.id, "id");
      const sent = { ...circle, intakes: put(circle.intakes, { ...intake, sentAt: intake.sentAt ?? now }) };
      const { keys, ...next } = applyStaff(sent, { do: "key", personId: intake.personId, key: command.key }, by, now);
      return { ...next, keys: keys.map((k) => (k.id === command.key.id ? { ...k, opens: "presentation" } : k)) };
    }
    case "intake-outcome": {
      may("clients");
      const { outcome: _o, ...intake } = find(circle.intakes, command.id, "id");
      return { ...circle, intakes: put<Intake>(circle.intakes, command.outcome ? { ...intake, outcome: command.outcome } : intake) };
    }
    case "drop-intake": {
      may("clients");
      // What someone has been given is not taken out of their hands. It goes when they do.
      if (find(circle.intakes, command.id, "id").sentAt) fail("id");
      return { ...circle, intakes: circle.intakes.filter((i) => i.id !== command.id) };
    }
    case "preview": {
      mayAll();
      const { preview } = command;
      const { rules } = circle;
      if (!rules.preview) fail("rules.preview");
      if (preview.until <= now || Date.parse(preview.until) - Date.parse(now) > rules.preview!.days * DAY) fail("preview.until");
      const consent = lastConsent(circle, preview.listingId);
      if (consent?.says !== "yes") return fail("consent");
      const stopped = circle.previews.map((p) => (p.listingId === preview.listingId && !p.stoppedAt && p.until > now ? { ...p, stoppedAt: now } : p));
      const next = { ...circle, previews: [...stopped, { ...preview, from: now, consentId: consent.id }] };
      return next.people
        .filter((p) => p.roles.includes("member") && (!preview.chosen.length || preview.chosen.includes(p.id)))
        .reduce((c, p) => tell(c, p.id, "preview", now, { listingId: preview.listingId }), next);
    }
    case "stop-preview":
      mayAll();
      return { ...circle, previews: put(circle.previews, { ...find(circle.previews, command.id, "id"), stoppedAt: now }) };
  }
}

/** Takes away everything about one person. A seller's written answers stay, because the law asks Adam to be able to show them. */
export function forget(circle: Circle, personId: string): Circle {
  const visits = new Set(circle.visits.filter((v) => v.personId === personId).map((v) => v.id));
  const not = <T extends { personId?: string }>(all: T[]) => all.filter((x) => x.personId !== personId);
  return {
    ...circle,
    people: circle.people.filter((p) => p.id !== personId),
    cards: circle.cards.filter((c) => c.id !== personId),
    rooms: circle.rooms.filter((r) => r.id !== personId),
    keys: not(circle.keys),
    visits: not(circle.visits),
    diaries: not(circle.diaries),
    feedback: not(circle.feedback),
    observations: circle.observations.filter((o) => !visits.has(o.id)),
    questions: not(circle.questions),
    messages: not(circle.messages),
    talks: not(circle.talks),
    wishes: not(circle.wishes),
    plans: circle.plans.filter((p) => p.id !== personId),
    intakes: not(circle.intakes),
    ...withoutBooks(circle, personId),
    textAnswers: circle.textAnswers.map(({ personId: who, ...a }) => (who && who !== personId ? { ...a, personId: who } : a)),
    consents: circle.consents.map(({ personId: who, ...c }) => (who && who !== personId ? { ...c, personId: who } : c)),
    pictureAnswers: circle.pictureAnswers.map(({ personId: who, ...a }) => (who && who !== personId ? { ...a, personId: who } : a)),
    previews: circle.previews.map((p) => ({ ...p, chosen: p.chosen.filter((c) => c !== personId) })),
  };
}

/** A book of value goes with its owner, and everything in it. */
function withoutBooks(circle: Circle, personId: string): Pick<Circle, "books" | "bookEvents" | "receipts" | "reminders"> {
  const gone = new Set(circle.books.filter((b) => b.personId === personId).map((b) => b.id));
  const not = <T extends { bookId: string }>(all: T[]) => all.filter((x) => !gone.has(x.bookId));
  return { books: circle.books.filter((b) => !gone.has(b.id)), bookEvents: not(circle.bookEvents), receipts: not(circle.receipts), reminders: not(circle.reminders) };
}

const MONTH = 30.44 * DAY;
/** Who is due to be forgotten: those Adam removed a while ago, and those past the time he and Mäklarringen have decided. */
export function dueToGo(circle: Circle, now: string): { people: string[]; applications: string[] } {
  const { keep = {} } = circle.rules;
  // A book is meant to be kept for years, so it has a time of its own and never goes with the shorter one.
  const months = (p: Person) => (p.book || circle.books.some((b) => b.personId === p.id) ? keep.book : p.roles.every((r) => r === "viewing") ? keep.viewing : keep.client);
  const old = (at: string, months?: number) => months !== undefined && Date.parse(now) - Date.parse(at) > months * MONTH;
  return {
    people: circle.people
      .filter((p) => !p.roles.some((r) => r === "owner" || r === "assistant"))
      .filter((p) => (p.state === "leaving" && Date.parse(now) - Date.parse(p.leavingAt ?? now) >= UNDO_MINUTES * 60_000) || old(p.seenAt ?? p.createdAt, months(p)))
      .map((p) => p.id),
    applications: circle.applications.filter((a) => old(a.at, keep.application)).map((a) => a.id),
  };
}
export function clearDue(circle: Circle, now: string): Circle {
  const due = dueToGo(circle, now);
  if (!due.people.length && !due.applications.length) return circle;
  return due.people.reduce(forget, { ...circle, applications: circle.applications.filter((a) => !due.applications.includes(a.id)) });
}

/* ---- Reading a command from the network ---- */

const label = text(300);
const words = text(4000);
const hash: Reader<string> = (v, p) => (typeof v === "string" && /^[0-9a-f]{64}$/.test(v) ? v : fail(p));
const newKey = object({ id, hash }, ["id", "hash"]);
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const phoneOf = (t: string) => t.replace(/[\s()-]/g, "");
export const isPhone = (t: string) => /^\+?\d{7,15}$/.test(phoneOf(t));
export const readEmail: Reader<string> = (v, p) => (typeof v === "string" && v.length <= 200 && EMAIL.test(v.trim()) ? v.trim().toLowerCase() : fail(p));
export const readPhone: Reader<string> = (v, p) => (typeof v === "string" && isPhone(v) ? v.trim() : fail(p));
const contact = object({ name: filled(120), email: readEmail, phone: readPhone, language: oneOf("sv", "en") }, ["name", "language"]);
const role = oneOf("viewing", "member", "resident", "seller", "assistant");
const parts = list(oneOf(...STAFF_PARTS), 3);
const homes = list(object({ id, as: oneOf("viewing", "seller", "buyer") }, ["id", "as"]), 60);
const interest = oneOf("yes", "maybe", "no");
const months = number(1, 120);

const COMMANDS: { [K in StaffCommand["do"]]: Reader<unknown> } = {
  invite: object({ do: label, id, contact, role, home: id, homes: list(id, 40), parts, greeting: words, key: newKey }, ["id", "contact", "role", "homes", "key"]),
  key: object({ do: label, personId: id, key: newKey, greeting: words }, ["personId", "key"]),
  person: object({ do: label, id, contact, roles: list(role, 5), homes, parts }, ["id", "contact", "roles", "homes"]),
  state: object({ do: label, id, state: oneOf("active", "paused", "leaving") }, ["id", "state"]),
  card: object({ do: label, card: object({ id, wishes: words, note: words, next: object({ what: filled(300), on: when }, ["what"]) }, ["id"]) }, ["card"]),
  room: object({ do: label, room: object({ id, greeting: words, homes: list(object({ id, comment: words, voice: object({ file: readFile, seconds: number(0, 600) }, ["file", "seconds"]), addedAt: when }, ["id"]), 40) }, ["id", "homes"]) }, ["room"]),
  "viewing-key": object({ do: label, key: object({ id, hash, code: filled(40) }, ["id", "hash", "code"]), listingId: id, viewingId: label, until: when }, ["key", "listingId", "until"]),
  guest: object({ do: label, visit: object({ id, personId: id, listingId: id, viewingId: label, start: when, createdAt: when }, ["id", "personId", "listingId"]), contact }, ["visit", "contact"]),
  "check-in": object({ do: label, visitId: id, here: flag }, ["visitId", "here"]),
  observe: object({ do: label, observation: object({ id, note: words, interest, followedUpAt: when }, ["id"]) }, ["observation"]),
  "follow-up": object({ do: label, visitId: id, text: words }, ["visitId"]),
  answer: object({ do: label, id, text: filled(4000) }, ["id", "text"]),
  application: object({ do: label, id, handled: flag }, ["id", "handled"]),
  rules: object({ do: label, rules: object({ approvedAt: when, preview: object({ days: number(1, 60) }, ["days"]), keep: object({ viewing: months, client: months, application: months, book: months }, []), ai: object({ monthly: number(0, 1e6) }, ["monthly"]), morning: flag }, []) }, ["rules"]),
  consent: object({ do: label, consent: object({ id, listingId: id, name: filled(120), says: oneOf("yes", "no"), how: label, text: words, version: label, at: when }, ["id", "listingId", "name", "says", "text", "version", "at"]) }, ["consent"]),
  "ask-pictures": object({ do: label, id, listingId: id, pictures: list(object({ id, version: id, alt: text(400), what: text(400) }, ["id"]), 200) }, ["id", "listingId", "pictures"]),
  "ask-text": object({ do: label, id, listingId: id, words: object({ headline: text(400), highlights: list(text(400), 40), description: list(text(8000), 80), areaTexts: list(text(8000), 40) }, ["highlights", "description", "areaTexts"]) }, ["id", "listingId", "words"]),
  steps: object({ do: label, steps: list(object({ id, listingId: id, what: filled(300), who: oneOf("adam", "seller"), on: readDay, doneAt: when, createdAt: when }, ["id", "listingId", "what", "who"]), 40) }, ["steps"]),
  "drop-step": object({ do: label, id }, ["id"]),
  update: object({ do: label, update: object({ id, listingId: id, text: filled(4000), day: readDay }, ["id", "listingId", "text"]) }, ["update"]),
  intake: object({ do: label, intake: readIntake, contact }, ["intake"]),
  "send-intake": object({ do: label, id, key: newKey }, ["id", "key"]),
  "intake-outcome": object({ do: label, id, outcome: oneOf("won", "lost") }, ["id"]),
  "drop-intake": object({ do: label, id }, ["id"]),
  preview: object({ do: label, preview: object({ id, listingId: id, until: when, chosen: list(id, 200) }, ["id", "listingId", "until", "chosen"]) }, ["preview"]),
  "stop-preview": object({ do: label, id }, ["id"]),
};
export function readStaffCommand(body: unknown): StaffCommand {
  const input = isRecord(body) ? body : fail("body");
  const read = typeof input.do === "string" && Object.hasOwn(COMMANDS, input.do) ? COMMANDS[input.do as StaffCommand["do"]] : undefined;
  if (!read) throw new InputError("do");
  return read(input, "command") as StaffCommand;
}
export const readChecks = list(oneOf(...CHECKS), CHECKS.length);
export { ACCESS_LEVELS };
