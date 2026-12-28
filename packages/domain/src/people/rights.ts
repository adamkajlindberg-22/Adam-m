import type { DocumentAccess, ListingDocument } from "../listings/types";
import type { Home, Portal } from "../portal/model";
import type { Circle, Person, Preview, SellerConsent, StaffPart } from "./types";

/**
 * Who may see what. The database decides the same things by itself, in `0002_people.sql`. This copy serves the
 * private test link, which has no server, and decides what the pages offer.
 */
export const isStaff = (p?: Person) => !!p && p.state === "active" && (p.roles.includes("owner") || p.roles.includes("assistant"));
export const isOwner = (p?: Person) => !!p && p.state === "active" && p.roles.includes("owner");
export const staffMay = (p: Person | undefined, part: StaffPart) => isOwner(p) || (isStaff(p) && !!p!.parts?.includes(part));

export const previewIsOn = (p: Preview, now: string) => !p.stoppedAt && p.from <= now && now < p.until;
export const lastConsent = (circle: Circle, listingId: string): SellerConsent | undefined =>
  circle.consents.filter((c) => c.listingId === listingId).reduce<SellerConsent | undefined>((a, b) => (a && a.at > b.at ? a : b), undefined);

/** The preview that lets this person in early, if there is one. */
export const previewFor = (circle: Circle, p: Person | undefined, listingId: string, now: string): Preview | undefined =>
  p?.state === "active" && p.roles.includes("member") ? circle.previews.find((x) => x.listingId === listingId && previewIsOn(x, now) && (!x.chosen.length || x.chosen.includes(p.id))) : undefined;

export function mayReadHome(circle: Circle, p: Person | undefined, home: { id: string; open: boolean }, now: string): boolean {
  if (p?.state !== "active") return false;
  if (isStaff(p)) return true;
  const link = p.homes.filter((h) => h.id === home.id);
  if (link.some((h) => h.as === "seller")) return true;
  return home.open ? p.roles.includes("member") || link.length > 0 : !!previewFor(circle, p, home.id, now);
}

export function mayReadDocument(p: Person | undefined, home: string, access: DocumentAccess): boolean {
  if (access === "public") return true;
  if (p?.state !== "active") return false;
  if (isStaff(p)) return true;
  const as = p.homes.filter((h) => h.id === home).map((h) => h.as);
  if (as.includes("seller") || as.includes("buyer")) return true;
  if (access === "buyer") return false;
  return p.roles.includes("member") || (access === "viewing-guest" && as.includes("viewing"));
}

/** What a visitor without a key gets of a home, and how much more there is. */
export interface Locked {
  pictures: number;
  plan: boolean;
  documents: ListingDocument["kind"][];
}

const ROOMS = 3;
/**
 * The short version. Everything about the price and the energy class stays, since a buyer must never be led on
 * by what is left out, and so does the way to the whole advertisement at Mäklarringen.
 */
export function shorten(h: Home): Home {
  const walk = h.walk.slice(0, ROOMS).map((r) => ({ ...r, plan: undefined, pictures: r.pictures.slice(0, 1) }));
  const count = (rooms: Home["walk"]) => rooms.reduce((n, r) => n + r.pictures.length, 0);
  const documents = h.documents.filter((d) => d.access === "public");
  const { plan, shots: _f, films: _g, association: _a, renovations: _r, heating: _h, ventilation: _v, windows: _w, broadband: _b, otherBuildings: _o, parkingNote: _p, areaSource: _s, apartmentNumber: _n, bedrooms: _d, outdoorNote: _t, ...kept } = h;
  return {
    ...kept,
    description: h.description.slice(0, 1),
    areaTexts: [],
    surroundings: [],
    walk,
    documents,
    locked: { pictures: count(h.walk) + h.surroundings.length - count(walk), plan: !!plan, documents: h.documents.filter((d) => d.access !== "public").map((d) => d.kind) },
  };
}
export const shortPortal = (portal: Portal): Portal => ({ ...portal, homes: portal.homes.map(shorten) });

/** The portal as one person may see it. `all` also holds homes that are not open. */
export function portalFor(circle: Circle, p: Person | undefined, all: Portal, open: Set<string>, now: string): Portal {
  return {
    ...all,
    homes: all.homes.flatMap((h) => {
      const isOpen = open.has(h.id);
      // Drafts are looked at in the Studio. On the pages only the seller and those let in early see one.
      const shown = isOpen || !isStaff(p);
      if (shown && mayReadHome(circle, p, { id: h.id, open: isOpen }, now)) return [{ ...h, documents: h.documents.filter((d) => mayReadDocument(p, h.id, d.access)), ...(isOpen ? {} : { early: previewFor(circle, p, h.id, now)?.until ?? "" }) }];
      return isOpen ? [shorten(h)] : [];
    }),
  };
}

/** One person's own part of the circle. Adam's card, his notes and everyone else stay out. */
export function onlyFor(circle: Circle, id: string, now: string): Circle {
  const me = circle.people.find((p) => p.id === id);
  const mine = <T extends { personId?: string }>(list: T[]) => list.filter((x) => x.personId === id);
  const sells = new Set(me?.homes.filter((h) => h.as === "seller").map((h) => h.id));
  const requests = circle.pictureRequests.filter((r) => sells.has(r.listingId));
  return {
    people: me ? [me] : [],
    cards: [],
    keys: [],
    observations: [],
    applications: [],
    messages: [],
    rooms: circle.rooms.filter((r) => r.id === id),
    visits: mine(circle.visits),
    diaries: mine(circle.diaries),
    feedback: mine(circle.feedback),
    questions: mine(circle.questions),
    talks: mine(circle.talks),
    wishes: mine(circle.wishes),
    plans: circle.plans.filter((p) => p.id === id),
    consents: circle.consents.filter((c) => sells.has(c.listingId)),
    pictureRequests: requests,
    pictureAnswers: circle.pictureAnswers.filter((a) => requests.some((r) => r.id === a.requestId)),
    previews: circle.previews.filter((p) => sells.has(p.listingId) || !!previewFor(circle, me, p.listingId, now)).map((p) => ({ ...p, chosen: p.chosen.includes(id) ? [id] : [] })),
    rules: circle.rules.preview ? { preview: circle.rules.preview } : {},
  };
}
