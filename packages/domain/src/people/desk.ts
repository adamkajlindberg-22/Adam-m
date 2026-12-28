import type { PresentedListing, Viewing } from "../listings/types";
import { tryKey } from "./client";
import { dayOf } from "./person";
import { lastConsent, previewIsOn } from "./rights";
import { lastTextAnswer, lastTextRequest } from "./sale";
import type { Application, Circle, ClientCard, ClientQuestion, Key, Person, PictureAnswer, PictureRequest, Preview, TextAnswer, TextRequest, Visit } from "./types";
import type { Library } from "../library/library";
import { records } from "../library/library";
import { lastAnswer, lastRequest } from "../pictures/approval";

/** Something about people that waits for Adam. */
export type DeskTask =
  | { kind: "application"; application: Application }
  | { kind: "question"; question: ClientQuestion; person: Person }
  | { kind: "next"; card: ClientCard; person: Person }
  | { kind: "follow-up"; listingId: string; day: string; count: number }
  | { kind: "preview-over"; preview: Preview }
  /** A seller has answered about the pictures of a home. */
  | { kind: "pictures"; listingId: string; request: PictureRequest; answer: PictureAnswer }
  | { kind: "text"; listingId: string; request: TextRequest; answer: TextAnswer };

/** Answers from sellers that Adam has not taken care of yet. */
export const sellerAnswers = (circle: Circle, library: Library): DeskTask[] =>
  records(library).flatMap(({ stored, edit }): DeskTask[] => {
    const listingId = stored.listing.id;
    const request = lastRequest(circle, listingId);
    const answer = request && lastAnswer(circle, request.id);
    const words = lastTextRequest(circle, listingId);
    const said = words && lastTextAnswer(circle, words.id);
    return [
      ...(answer && answer.id !== edit.seenAnswer ? [{ kind: "pictures" as const, listingId, request, answer }] : []),
      ...(said && said.id !== edit.seenText ? [{ kind: "text" as const, listingId, request: words, answer: said }] : []),
    ];
  });

export const sessionOf = (v: Visit) => `${v.listingId}.${dayOf(v.start ?? v.checkedInAt ?? v.createdAt)}`;

export function deskTasks(circle: Circle, now: string, draft: (listingId: string) => boolean): DeskTask[] {
  const person = (id: string) => circle.people.find((p) => p.id === id && p.state !== "leaving");
  const waiting = new Map<string, number>();
  for (const v of circle.visits) {
    if (!v.checkedInAt || !person(v.personId) || circle.observations.find((o) => o.id === v.id)?.followedUpAt) continue;
    waiting.set(sessionOf(v), (waiting.get(sessionOf(v)) ?? 0) + 1);
  }
  return [
    ...circle.applications.filter((a) => !a.handledAt).map((application) => ({ kind: "application" as const, application })),
    ...circle.questions.flatMap((question) => {
      const p = question.answeredAt ? undefined : person(question.personId);
      return p ? [{ kind: "question" as const, question, person: p }] : [];
    }),
    ...circle.cards.flatMap((card) => {
      const p = card.next && (!card.next.on || dayOf(card.next.on) <= dayOf(now)) ? person(card.id) : undefined;
      return p ? [{ kind: "next" as const, card, person: p }] : [];
    }),
    ...[...waiting].map(([key, count]) => ({ kind: "follow-up" as const, listingId: key.split(".")[0]!, day: key.split(".")[1]!, count })),
    // A preview is only the beginning. When it is over, the home should go out to everyone.
    ...circle.previews.filter((p) => !previewIsOn(p, now) && p.from <= now && draft(p.listingId) && !circle.previews.some((q) => q.listingId === p.listingId && q.from > p.from)).map((preview) => ({ kind: "preview-over" as const, preview })),
  ];
}

export type KeyState = "none" | "waiting" | "used" | "expired";
/** Where a client's own key stands. */
export function keyState(circle: Circle, personId: string, now: string): { state: KeyState; key?: Key } {
  const key = circle.keys.filter((k) => k.kind === "personal" && k.personId === personId && !k.revokedAt).at(-1);
  if (!key) return { state: "none" };
  return { key, state: key.usedAt ? "used" : tryKey(circle, key, now) === "expired" ? "expired" : "waiting" };
}

export const viewingKeyFor = (circle: Circle, listingId: string, now: string): Key | undefined => circle.keys.find((k) => k.kind === "viewing" && k.listingId === listingId && !k.revokedAt && k.expiresAt > now);

/** People with the same number or address, so that Adam sees when a guest is someone he knows. */
export function sameContact(circle: Circle, p: Person): Person[] {
  const digits = (t?: string) => t?.replace(/\D/g, "").replace(/^(46|0)/, "");
  return circle.people.filter((o) => o.id !== p.id && o.state !== "leaving" && ((!!p.email && o.email === p.email) || (!!p.phone && digits(o.phone) === digits(p.phone))));
}

/** Previews wait for the rules, for the seller's yes and for the home to be a draft. The first that is missing is told. */
export const previewBlock = (circle: Circle, home: Pick<PresentedListing, "id" | "hero">): "rules" | "consent" | "picture" | undefined =>
  !circle.rules.preview ? "rules" : lastConsent(circle, home.id)?.says !== "yes" ? "consent" : !home.hero ? "picture" : undefined;

/** Whose viewing has moved, and to what. Sent to those who have signed up. */
export function movedViewings(before: PresentedListing[], after: PresentedListing[], circle: Circle, now: string): { personId: string; listingId: string }[] {
  const times = (homes: PresentedListing[], v: Visit): Viewing | undefined => homes.find((h) => h.id === v.listingId)?.viewings.find((x) => x.id === v.viewingId);
  return circle.visits
    .filter((v) => v.viewingId && !v.cancelledAt && !v.checkedInAt && (!v.start || v.start > now))
    .filter((v) => {
      const was = times(before, v);
      return was && times(after, v)?.start !== was.start;
    })
    .map((v) => ({ personId: v.personId, listingId: v.listingId }));
}
