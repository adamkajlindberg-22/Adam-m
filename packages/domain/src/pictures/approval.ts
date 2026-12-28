import type { HomeRecord, Library, StoredPicture } from "../library/library";
import type { ListingOverride } from "../listings/types";
import type { Circle, PictureAnswer, PictureRequest } from "../people/types";
import { alteredWords } from "../portal/build";
import type { Picture } from "../portal/model";
import type { PictureLabel } from "./recipe";
import { versionInUse } from "./versions";

/** One picture the seller is asked about, as it will be shown. */
export interface AskedPicture {
  id: string;
  /** What is to stand in its place. */
  version?: string;
  /** What it is of. */
  alt?: string;
  /** What Adam himself has written about how it was altered. */
  what?: string;
}
/** The same picture with what the seller needs to see it, before anyone else can. */
export interface AskedView {
  id: string;
  version?: string;
  picture: StoredPicture;
  label?: PictureLabel;
  original?: StoredPicture;
}

/** A version that waits for the seller, unless the picture has been replaced since. */
const waitingVersion = (library: Library, edit: ListingOverride, id: string) => versionInUse(library, edit.waiting, id);

/** Every picture of a home in the order it is seen, each as it will look: with the versions that wait for the seller in place. */
export function picturesToAsk(library: Library, { home, edit }: Pick<HomeRecord, "home" | "edit">): AskedPicture[] {
  const photos = new Set(home.media.filter((m) => m.kind === "photo" && library.media[m.id]).map((m) => m.id));
  const order = new Set([...(home.hero ? [home.hero] : []), ...home.walk.flatMap((r) => r.media), ...home.surroundings, ...(edit.rooms ? [] : photos)].filter((id) => photos.has(id)));
  return [...order].map((id) => {
    const version = (waitingVersion(library, edit, id) ?? versionInUse(library, edit.versions, id))?.id;
    const alt = edit.alt?.[id] ?? home.media.find((m) => m.id === id)?.caption;
    const what = edit.altered?.[id]?.what;
    return { id, ...(version ? { version } : {}), ...(alt ? { alt } : {}), ...(what ? { what } : {}) };
  });
}

/** Whether every picture belongs to the home, and every version to its picture. A test is never shown to a seller. */
export function mayAskAbout(library: Library, record: Pick<HomeRecord, "home"> | undefined, pictures: AskedPicture[]): boolean {
  const known = new Set(record?.home.media.map((m) => m.id));
  return pictures.length > 0 && pictures.every((p) => known.has(p.id) && (!p.version || versionInUse(library, { [p.id]: p.version }, p.id)));
}

/** What the seller sees. The database gives the same, in `portal.asked_pictures`. */
export const askedViews = (library: Library, request: Pick<PictureRequest, "pictures">): AskedView[] =>
  request.pictures.flatMap(({ id, version: wanted }): AskedView[] => {
    const original = library.media[id];
    if (!original) return [];
    const version = wanted ? library.versions[wanted] : undefined;
    const made = version && version.of === id && !version.test ? library.media[version.id] : undefined;
    return [{ id, ...(wanted ? { version: wanted } : {}), picture: made ?? original, ...(made && version!.label ? { label: version!.label } : {}), ...(made ? { original } : {}) }];
  });

export interface Approval {
  request: PictureRequest;
  answer?: PictureAnswer;
  /** Pictures that are new or have been worked on since the question was asked. The answer does not cover them. */
  since: string[];
}
const latest = <T extends { at: string }>(all: T[]): T | undefined => all.reduce<T | undefined>((a, b) => (a && a.at > b.at ? a : b), undefined);
export const lastRequest = (circle: Circle, listingId: string) => latest(circle.pictureRequests.filter((r) => r.listingId === listingId));
export const lastAnswer = (circle: Circle, requestId: string) => latest(circle.pictureAnswers.filter((a) => a.requestId === requestId));

/** Whoever sells the home and can be asked. */
export const sellersOf = (circle: Circle, listingId: string) => circle.people.filter((p) => p.state === "active" && p.homes.some((h) => h.id === listingId && h.as === "seller"));

/** Where the latest question about a home's pictures stands. */
export function approvalOf(circle: Circle, listingId: string, now: AskedPicture[]): Approval | undefined {
  const request = lastRequest(circle, listingId);
  if (!request) return undefined;
  const asked = new Map(request.pictures.map((p) => [p.id, p.version]));
  const answer = lastAnswer(circle, request.id);
  return { request, ...(answer ? { answer } : {}), since: now.filter((p) => !asked.has(p.id) || asked.get(p.id) !== p.version).map((p) => p.id) };
}

/** What Adam's layer becomes when he has read the answer: the approved versions are shown, and nothing else changes. */
export function settleAnswer(edit: ListingOverride, request: PictureRequest, answer: PictureAnswer): ListingOverride {
  const { waiting = {}, ...rest } = edit;
  const next: ListingOverride = { ...rest, seenAnswer: answer.id };
  if (answer.says !== "yes") return Object.keys(waiting).length ? { ...next, waiting } : next;
  const asked = new Map(request.pictures.map((p) => [p.id, p.version]));
  const approved = Object.entries(waiting).filter(([id, v]) => asked.get(id) === v);
  const left = Object.entries(waiting).filter(([id, v]) => asked.get(id) !== v);
  return { ...next, ...(approved.length ? { versions: { ...edit.versions, ...Object.fromEntries(approved) } } : {}), ...(left.length ? { waiting: Object.fromEntries(left) } : {}) };
}

/** The picture as visitors will see it, label and all. */
export function viewToPicture({ picture, label = picture.declared, original, id }: AskedView, asked: AskedPicture | undefined, alt: string, locale: "sv" | "en"): Picture {
  const what = alteredWords(label?.[locale], asked?.what);
  const { declared: _d, ...file } = picture;
  return { ...file, id, alt, ...(what ? { altered: { what, ...(label?.ai ? { ai: true } : {}), ...(original ? { original: { ...original, id: `${id}-original`, alt } } : {}) } } : {}) };
}
