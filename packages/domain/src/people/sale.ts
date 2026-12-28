import type { PresentedListing } from "../listings/types";
import { lastAnswer, lastRequest } from "../pictures/approval";
import { same } from "../same";
import { dayOf } from "./person";
import { lastConsent } from "./rights";
import type { AskedText, Circle, Likeness, PictureAnswer, PictureRequest, Preview, SaleDay, SaleNumbers, SaleStep, SaleUpdate, SellerConsent, TextAnswer, TextRequest } from "./types";
import { buyersLike } from "./wishes";

/* ---- What the seller says yes to ---- */

/** A new wording gets a new version, and the old answers keep the words they were given to. The web and the app ask with the same words. */
export const PICTURES_VERSION = "2026-12-28";
export const TEXT_VERSION = "2026-12-28";
export const CONSENT_VERSION = "2026-12-28";

/* ---- The seller's yes to the words ---- */

export const textToAsk = (h: Pick<PresentedListing, "headline" | "highlights" | "description" | "areaTexts">): AskedText => ({
  ...(h.headline ? { headline: h.headline } : {}),
  highlights: h.highlights,
  description: h.description,
  areaTexts: h.areaTexts.map((t) => t.text),
});
const latest = <T extends { at: string }>(all: T[]): T | undefined => all.reduce<T | undefined>((a, b) => (a && a.at > b.at ? a : b), undefined);
export const lastTextRequest = (circle: Circle, listingId: string) => latest(circle.textRequests.filter((r) => r.listingId === listingId));
export const lastTextAnswer = (circle: Circle, requestId: string) => latest(circle.textAnswers.filter((a) => a.requestId === requestId));

export interface TextApproval {
  request: TextRequest;
  answer?: TextAnswer;
  /** The words have been changed since the question was asked, so the answer is about something else. */
  changed: boolean;
}
export function textApprovalOf(circle: Circle, listingId: string, now: AskedText): TextApproval | undefined {
  const request = lastTextRequest(circle, listingId);
  if (!request) return undefined;
  const answer = lastTextAnswer(circle, request.id);
  return { request, ...(answer ? { answer } : {}), changed: !same(request.words, now) };
}

/* ---- The interest, counted ---- */

/** The database counts the same for the seller, in `portal.sale_numbers`. */
export function saleNumbers(circle: Circle, listingId: string, home: Likeness): SaleNumbers {
  const counts = new Set(circle.people.filter((p) => !p.roles.some((r) => r === "owner" || r === "assistant") && !p.homes.some((h) => h.id === listingId && h.as === "seller")).map((p) => p.id));
  const days = new Map<string, SaleDay>();
  for (const v of circle.visits) {
    if (v.listingId !== listingId || v.cancelledAt || !counts.has(v.personId)) continue;
    const day = dayOf(v.start ?? v.checkedInAt ?? v.createdAt);
    const at = days.get(day) ?? { day, signed: 0, came: 0, yes: 0, maybe: 0, no: 0 };
    const says = circle.feedback.find((f) => f.id === v.id)?.interest;
    days.set(day, { ...at, signed: at.signed + 1, came: at.came + (v.checkedInAt ? 1 : 0), ...(says ? { [says]: at[says] + 1 } : {}) });
  }
  return {
    id: listingId,
    saved: circle.plans.filter((p) => counts.has(p.id) && p.saved.includes(listingId)).length,
    questions: circle.questions.filter((q) => q.listingId === listingId && counts.has(q.personId)).length,
    days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
    buyers: buyersLike(circle, home, (p) => !counts.has(p)),
  };
}

/* ---- What has happened, and what comes next ---- */

/** By day, and those without one in the order Adam gave them. */
export const inPlanOrder = (a: SaleStep, b: SaleStep) => (a.on ?? "9").localeCompare(b.on ?? "9") || a.createdAt.localeCompare(b.createdAt);

export type Moment =
  | { kind: "step"; at?: string; step: SaleStep }
  | { kind: "viewing"; at: string; day: string; numbers?: SaleDay }
  | { kind: "pictures" | "text"; at: string; answer: PictureAnswer | TextAnswer }
  | { kind: "consent"; at: string; consent: SellerConsent }
  | { kind: "preview"; at: string; preview: Preview }
  | { kind: "update"; at: string; update: SaleUpdate };

/** The way from the first photograph to the day the keys change hands. The latest first, and what is ahead in the order it comes. */
export function saleStory(circle: Circle, listingId: string, viewings: { start?: string }[], now: string, numbers = circle.sales.find((s) => s.id === listingId)): { ahead: Moment[]; past: Moment[] } {
  const here = <T extends { listingId: string }>(all: T[]) => all.filter((x) => x.listingId === listingId);
  const steps = here(circle.steps).sort(inPlanOrder);
  const coming = viewings.flatMap((v) => (v.start && v.start > now ? [v.start] : []));
  const today = dayOf(now);
  const ahead: Moment[] = [
    ...steps.filter((s) => !s.doneAt).map((step): Moment => ({ kind: "step", step, ...(step.on ? { at: step.on } : {}) })),
    ...coming.map((at): Moment => ({ kind: "viewing", at, day: dayOf(at), numbers: numbers?.days.find((d) => d.day === dayOf(at)) })),
  ];
  const past: Moment[] = [
    ...steps.filter((s) => s.doneAt).map((step): Moment => ({ kind: "step", step, at: step.doneAt! })),
    ...(numbers?.days ?? []).filter((d) => d.day < today || (d.day === today && d.came > 0 && !coming.some((c) => dayOf(c) === today))).map((d): Moment => ({ kind: "viewing", at: d.day, day: d.day, numbers: d })),
    ...here(circle.pictureRequests).flatMap((r) => circle.pictureAnswers.filter((a) => a.requestId === r.id)).map((answer): Moment => ({ kind: "pictures", at: answer.at, answer })),
    ...here(circle.textRequests).flatMap((r) => circle.textAnswers.filter((a) => a.requestId === r.id)).map((answer): Moment => ({ kind: "text", at: answer.at, answer })),
    ...here(circle.consents).map((consent): Moment => ({ kind: "consent", at: consent.at, consent })),
    ...here(circle.previews).map((preview): Moment => ({ kind: "preview", at: preview.from, preview })),
    ...here(circle.updates).map((update): Moment => ({ kind: "update", at: update.at, update })),
  ];
  // A step without a day keeps the place Adam gave it, after those that have one.
  return { ahead: ahead.sort((a, b) => (a.at ?? "9").localeCompare(b.at ?? "9")), past: past.sort((a, b) => b.at!.localeCompare(a.at!)) };
}

export type Todo = { kind: "pictures"; request: PictureRequest } | { kind: "text"; request: TextRequest } | { kind: "consent" } | { kind: "step"; step: SaleStep };
/** What waits for the seller right now. */
export function saleTodos(circle: Circle, listingId: string): Todo[] {
  const pictures = lastRequest(circle, listingId);
  const words = lastTextRequest(circle, listingId);
  return [
    ...(pictures && !lastAnswer(circle, pictures.id) ? [{ kind: "pictures" as const, request: pictures }] : []),
    ...(words && !lastTextAnswer(circle, words.id) ? [{ kind: "text" as const, request: words }] : []),
    ...(circle.rules.preview && !lastConsent(circle, listingId) ? [{ kind: "consent" as const }] : []),
    ...circle.steps.filter((s) => s.listingId === listingId && s.who === "seller" && !s.doneAt).sort(inPlanOrder).map((step) => ({ kind: "step" as const, step })),
  ];
}
