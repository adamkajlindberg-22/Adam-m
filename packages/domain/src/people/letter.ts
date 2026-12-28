import type { PresentedListing } from "../listings/types";
import { records, type Library } from "../library/library";
import { lastAnswer, lastRequest } from "../pictures/approval";
import { keyState } from "./desk";
import { dayOf } from "./person";
import { lastTextAnswer, lastTextRequest } from "./sale";
import type { Application, Circle, ClientQuestion, Intake, Interest, Person } from "./types";

/** Why someone should hear from Adam today. Always something that has happened in the portal, never a guess. */
export type Why =
  | { kind: "next"; what: string; on?: string }
  | { kind: "follow-up"; listingId: string; day: string; interest?: Interest }
  | { kind: "key"; days: number }
  | { kind: "opened"; intake: Intake }
  | { kind: "quiet"; listingId: string; days: number }
  | { kind: "answer"; about: "pictures" | "text"; says: "yes" | "changes"; listingId: string };
export interface Letter {
  day: string;
  viewings: { listingId: string; viewingId?: string; start: string; end?: string; signed: number }[];
  meetings: { intake: Intake; person: Person }[];
  applications: Application[];
  questions: { question: ClientQuestion; person: Person }[];
  contact: { person: Person; why: Why[] }[];
}
type LetterHome = Pick<PresentedListing, "id" | "status" | "viewings"> & { seenAnswer?: string; seenText?: string };

/** Every home that Adam is working with: neither sold nor put away. */
export const letterHomes = (library: Library): LetterHome[] =>
  records(library)
    .filter((r) => r.state === "open" || r.state === "draft")
    .map((r) => ({ ...r.home, id: r.stored.listing.id, seenAnswer: r.edit.seenAnswer, seenText: r.edit.seenText }));

const DAY = 86_400_000;
/** A key that nobody has opened for this long may never have arrived. */
export const KEY_QUIET_DAYS = 3;
/** A seller hears from Adam at least this often. */
export const SELLER_QUIET_DAYS = 7;
const daysBetween = (from: string, to: string) => Math.floor((Date.parse(to) - Date.parse(from)) / DAY);

/** What the day holds: viewings, meetings, what has come in, and whom to call. `homes` are those that are not sold or put away. */
export function morningLetter(circle: Circle, homes: LetterHome[], now: string): Letter {
  const day = dayOf(now);
  const person = (id?: string) => circle.people.find((p) => p.id === id && p.state === "active");
  const contact = new Map<string, Why[]>();
  const add = (id: string | undefined, why: Why) => {
    if (id && person(id)) contact.set(id, [...(contact.get(id) ?? []), why]);
  };

  for (const { id, next } of circle.cards) if (next && (!next.on || dayOf(next.on) <= day)) add(id, { kind: "next", ...next });
  for (const v of circle.visits) {
    const seen = v.checkedInAt && dayOf(v.start ?? v.checkedInAt);
    if (!seen || seen >= day || circle.observations.find((o) => o.id === v.id)?.followedUpAt) continue;
    const interest = circle.feedback.find((f) => f.id === v.id)?.interest ?? circle.observations.find((o) => o.id === v.id)?.interest;
    add(v.personId, { kind: "follow-up", listingId: v.listingId, day: seen, ...(interest ? { interest } : {}) });
  }
  for (const p of circle.people) {
    const { state, key } = keyState(circle, p.id, now);
    if (state === "waiting" && !p.seenAt && daysBetween(key!.createdAt, now) >= KEY_QUIET_DAYS) add(p.id, { kind: "key", days: daysBetween(key!.createdAt, now) });
  }
  for (const intake of circle.intakes) if (intake.openedAt && !intake.outcome && !(intake.meeting && intake.meeting > now)) add(intake.personId, { kind: "opened", intake });
  for (const h of homes) {
    const pictures = lastRequest(circle, h.id);
    const looked = pictures && lastAnswer(circle, pictures.id);
    if (looked && looked.id !== h.seenAnswer) add(looked.personId, { kind: "answer", about: "pictures", says: looked.says, listingId: h.id });
    const words = lastTextRequest(circle, h.id);
    const read = words && lastTextAnswer(circle, words.id);
    if (read && read.id !== h.seenText) add(read.personId, { kind: "answer", about: "text", says: read.says, listingId: h.id });
    for (const p of circle.people.filter((x) => x.homes.some((l) => l.id === h.id && l.as === "seller"))) {
      const heard = [p.createdAt, ...circle.updates.filter((u) => u.listingId === h.id).map((u) => u.at), ...circle.questions.filter((q) => q.personId === p.id && q.answeredAt).map((q) => q.answeredAt!)].sort().at(-1)!;
      if (daysBetween(heard, now) >= SELLER_QUIET_DAYS) add(p.id, { kind: "quiet", listingId: h.id, days: daysBetween(heard, now) });
    }
  }

  return {
    day,
    viewings: homes
      .flatMap((h) => h.viewings.flatMap((v) => (v.start && dayOf(v.start) === day ? [{ listingId: h.id, viewingId: v.id, start: v.start, ...(v.end ? { end: v.end } : {}), signed: circle.visits.filter((x) => x.listingId === h.id && x.viewingId === v.id && !x.cancelledAt).length }] : [])))
      .sort((a, b) => a.start.localeCompare(b.start)),
    meetings: circle.intakes
      .flatMap((intake) => {
        const p = intake.meeting && dayOf(intake.meeting) === day && !intake.outcome ? person(intake.personId) : undefined;
        return p ? [{ intake, person: p }] : [];
      })
      .sort((a, b) => a.intake.meeting!.localeCompare(b.intake.meeting!)),
    applications: circle.applications.filter((a) => !a.handledAt),
    questions: circle.questions.flatMap((question) => {
      const p = question.answeredAt ? undefined : person(question.personId);
      return p ? [{ question, person: p }] : [];
    }),
    // Whoever has the most reasons to hear from Adam comes first.
    contact: [...contact].map(([id, why]) => ({ person: person(id)!, why })).sort((a, b) => b.why.length - a.why.length || a.person.name.localeCompare(b.person.name, "sv")),
  };
}

export interface MonthGoals {
  /** As 2026-12. */
  month: string;
  valuations: number;
  intakes: number;
  sent: number;
}
/** What the portal has given Adam, counted from the first day it was used. */
export interface Goals {
  months: MonthGoals[];
  /** Half of the presentations were made faster than this, in minutes from the first save to the key. */
  minutes?: number;
  /** Books whose owner has been here in the last year. */
  books: number;
  guests: number;
  /** Guests at a viewing who are now members. */
  joined: number;
  /** Requests that came through a link a client has passed on. */
  tips: number;
}
export function goalsOf(all: Circle, now: string, months = 6): Goals {
  const trial = new Set(all.people.filter((p) => p.trial).map((p) => p.id));
  const circle: Circle = trial.size ? { ...all, people: all.people.filter((p) => !trial.has(p.id)), questions: all.questions.filter((q) => !trial.has(q.personId)), visits: all.visits.filter((v) => !trial.has(v.personId)), intakes: all.intakes.filter((i) => !trial.has(i.personId)) } : all;
  const monthOf = (iso: string) => dayOf(iso).slice(0, 7);
  const [y, m] = monthOf(now).split("-").map(Number) as [number, number];
  const names = Array.from({ length: months }, (_, i) => new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7));
  const first = monthOf(circle.people.map((p) => p.createdAt).sort()[0] ?? now);
  const asked = [...circle.applications.filter((a) => a.kind === "valuation"), ...circle.questions.filter((q) => q.kind === "valuation")];
  const took = circle.intakes.flatMap((i) => (i.sentAt ? [(Date.parse(i.sentAt) - Date.parse(i.createdAt)) / 60_000] : [])).sort((a, b) => a - b);
  // A code nobody has been given is not a tip from a client.
  const codes = new Set(circle.people.map((p) => p.tip));
  const guests = new Set(circle.visits.filter((v) => v.checkedInAt).map((v) => v.personId));
  const here = circle.people.filter((p) => guests.has(p.id));
  return {
    months: names.filter((month) => month >= first).map((month) => ({
      month,
      valuations: asked.filter((a) => monthOf(a.at) === month).length,
      intakes: circle.intakes.filter((i) => monthOf(i.createdAt) === month).length,
      sent: circle.intakes.filter((i) => i.sentAt && monthOf(i.sentAt) === month).length,
    })),
    ...(took.length ? { minutes: took[Math.floor((took.length - 1) / 2)]! } : {}),
    books: circle.people.filter((p) => p.book && p.state === "active" && Date.parse(now) - Date.parse(p.seenAt ?? p.createdAt) < 365 * DAY).length,
    guests: here.length,
    joined: here.filter((p) => p.roles.includes("member")).length,
    tips: circle.applications.filter((a) => a.via && codes.has(a.via)).length,
  };
}
