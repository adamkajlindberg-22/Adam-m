import type { AssociationReport } from "../association/types";
import type { KnowledgeLayer } from "../knowledge/types";
import { factOf, FACT_KEYS, withFacts, type FactKey, type FactValue, type FactValues } from "../listings/facts";
import { reconcile, type Store, type StoredListing, type SyncReport } from "../listings/reconcile";
import type { SourceSnapshot } from "../listings/source";
import type { Bilingual, Held, Listing, ListingDocument, ListingOverride, PresentedListing, Question } from "../listings/types";
import type { Picture } from "../portal/model";
import type { FilmFile } from "../pictures/direction";
import type { ModelResult, PictureLabel, PictureVersion } from "../pictures/recipe";
import { outdated } from "../pictures/versions";
import { same } from "../same";

/** The name of the source that is Adam himself. */
export const OWN = "adam";

export type StoredPicture = Pick<Picture, "path" | "widths" | "width" | "height" | "blur" | "mark"> & {
  /** What the file said about itself when it came: that it had been altered or made by an AI. It is shown with the picture. */
  declared?: PictureLabel;
};

export interface SyncRun {
  id: string;
  source: string;
  startedBy: "schedule" | "adam" | "hand";
  startedAt: string;
  finishedAt?: string;
  status: "running" | "ok" | "failed";
  report?: SyncReport;
  /** Pictures and documents that could not be copied. The old copies stay. */
  failedFiles?: string[];
  /** `empty` is a profile that suddenly lists nothing: it is believed only when the next reading says the same. */
  error?: { code: "unreachable" | "format" | "empty" | "stopped" | "other"; message: string };
}

/** Our own copy of a document. */
export interface StoredDocument {
  /** Below the documents folder, or complete when it starts with a slash. */
  path: string;
  size: number;
  /** Says which version of the source's file this is. */
  hash: string;
  /** The version whose text the portal has read. Another hash than above means that it must be read again. */
  read?: string;
  /** What an annual report says in figures. */
  report?: AssociationReport;
}

/** Words from a client. Shown only with a date on which the client said yes. */
export interface Quote {
  id: string;
  text: string;
  english?: string;
  author: string;
  consentAt?: string;
}

/** Adam's own layer on his profile. Works like the one on a home. */
export interface ProfileEdit {
  set: { title?: string; phone?: string; about?: string[] };
  english?: Record<string, string>;
  portrait?: string;
  quotes: Quote[];
}

/** Everything the portal knows. Only the import and the Studio see it; visitors get what `buildPortal` lets through. */
export interface Library {
  /** One per place homes come from. The import owns its own and never touches Adam's. */
  stores: Store[];
  edits: ListingOverride[];
  profile?: ProfileEdit;
  media: Record<string, StoredPicture>;
  documents: Record<string, StoredDocument>;
  /** Every version of every picture. The picture of a version lies among the others, under the version's own id. */
  versions: Record<string, PictureVersion>;
  results: Record<string, ModelResult>;
  films: Record<string, FilmFile>;
  english: Record<string, string>;
  runs: SyncRun[];
  /** Adam's own answers, rates and words about the areas, on top of what the portal came with. */
  guide?: KnowledgeLayer;
  /** Pages that no longer say what an answer builds on, with the sentences that are gone. */
  changed?: { url: string; checkedAt: string; lost: string[] }[];
}

export const emptyLibrary = (): Library => ({ stores: [], edits: [], media: {}, documents: {}, versions: {}, results: {}, films: {}, english: {}, runs: [] });

/**
 * Takes in what a source says right now. Adam's own homes and his layer pass through untouched.
 * A home keeps the web address it first got, and two homes in the same house never share one.
 */
export function foldSnapshot(library: Library, snapshot: SourceSnapshot): { library: Library; report: SyncReport } {
  if (snapshot.source === OWN) throw new Error("A source may not write among Adam's own homes");
  const others = library.stores.filter((s) => s.source !== snapshot.source);
  const before = library.stores.find((s) => s.source === snapshot.source);
  const slugs = new Map([...others, ...(before ? [before] : [])].flatMap((s) => s.listings.map((l) => [l.listing.id, l.listing.slug])));
  const listings = snapshot.listings.map((listing) => {
    const slug = slugs.get(listing.id) ?? freeSlug(listing.slug, new Set(slugs.values()));
    slugs.set(listing.id, slug);
    return { ...listing, slug };
  });
  const { store, report } = reconcile(before, { ...snapshot, listings });
  return { library: { ...library, stores: [store, ...others] }, report };
}

export function freeSlug(wanted: string, taken: Set<string>): string {
  for (let n = 1; ; n++) {
    const slug = n === 1 ? wanted : `${wanted}-${n}`;
    if (!taken.has(slug)) return slug;
  }
}

/** Where a home stands, in the order it is decided. Only `open` is ever shown to a visitor. */
export type HomeState = "missing" | "away" | "withdrawn" | "draft" | "hidden" | "open";

export interface HomeRecord {
  source: string;
  stored: StoredListing;
  edit: ListingOverride;
  state: HomeState;
  home: PresentedListing;
}

export function stateOf(stored: StoredListing, edit: ListingOverride, own: boolean): HomeState {
  if (stored.missingSince) {
    const decision = edit.afterSource?.since === stored.missingSince ? edit.afterSource.as : undefined;
    if (!decision) return "missing";
    if (decision === "away") return "away";
  } else if (stored.listing.status === "withdrawn" && !edit.set?.status) return "withdrawn";
  return edit.visibility ?? (own ? "draft" : "open");
}

/** Puts Adam's layer on top of the source's facts. */
export function present(listing: Listing, edit: ListingOverride = { id: listing.id }, own = false): PresentedListing {
  const off = (edit.hidden ?? []).filter((h) => edit.set?.[h.field] === undefined);
  const merged = withFacts(listing, { ...edit.set, ...Object.fromEntries(off.map((h) => [h.field, undefined])) }) as Partial<Listing>;
  for (const field of (edit.hidden ?? []).flatMap((h) => h.also ?? [])) delete merged[field];
  const media = [...listing.media, ...(edit.pictures ?? [])];
  const known = new Set(media.map((m) => m.id));
  const here = (ids: string[]) => ids.filter((id) => known.has(id));
  // Pictures the source has since removed drop out of the walk instead of leaving holes.
  const walk = (edit.rooms ?? []).map((r) => ({ ...r, media: here(r.media) })).filter((r) => r.media.length > 0);
  const surroundings = here(edit.surroundings ?? []);
  const unplaced = edit.rooms ? unplacedPictures(listing, edit) : [];
  if (unplaced.length) walk.push({ id: MORE_PICTURES, label: "Fler bilder", media: unplaced });
  return {
    ...(merged as Listing),
    position: edit.position ?? listing.position,
    viewings: [...listing.viewings, ...(edit.viewings ?? [])],
    media,
    documents: [...listing.documents.map((d) => ({ ...d, access: edit.access?.[d.id] ?? usualAccess(d) })), ...(edit.documents ?? [])],
    walk,
    surroundings,
    hero: edit.hero && known.has(edit.hero) ? edit.hero : media.find((m) => m.kind === "photo")?.id,
    heroFocus: edit.heroFocus,
    alt: edit.alt ?? {},
    altered: edit.altered ?? {},
    versions: edit.versions ?? {},
    direction: edit.direction ?? {},
    films: edit.films ?? {},
    mandatoryExtras: edit.mandatoryExtras ?? [],
    portalOnly: edit.portalOnly ?? own,
    own,
  };
}

/** The description of the home is for everyone, as the law wants it. The rest is for whoever sees the whole presentation. */
export const usualAccess = (d: Pick<ListingDocument, "kind">): ListingDocument["access"] => (d.kind === "description" ? "public" : "viewing-guest");

/** The room that collects what nobody has placed yet, so a new picture at the source is never lost. */
export const MORE_PICTURES = "fler-bilder";

export function unplacedPictures(listing: Listing, edit: ListingOverride): string[] {
  const placed = new Set([...(edit.rooms ?? []).flatMap((r) => r.media), ...(edit.surroundings ?? [])]);
  return [...listing.media, ...(edit.pictures ?? [])].filter((m) => m.kind === "photo" && !placed.has(m.id)).map((m) => m.id);
}

export function records(library: Library): HomeRecord[] {
  const edits = new Map(library.edits.map((e) => [e.id, e]));
  return library.stores.flatMap(({ source, listings }) =>
    listings.map((stored) => {
      const own = source === OWN;
      const edit = edits.get(stored.listing.id) ?? { id: stored.listing.id };
      const state = stateOf(stored, edit, own);
      const home = present(stored.listing, edit, own);
      if (stored.missingSince && edit.afterSource?.as === "sold") home.status = "sold";
      return { source, stored, edit, state, home };
    }),
  );
}

export const openHomes = (library: Library): PresentedListing[] => records(library).filter((r) => r.state === "open").map((r) => r.home);

/** Homes that are not out for everyone but may be shown to some: the seller, and members in a preview. */
export const heldHomes = (library: Library): PresentedListing[] => records(library).filter((r) => r.state === "draft" || r.state === "hidden").map((r) => r.home);

/** The only way homes leave the portal for a public service. Portal-only homes are never included. */
export const forPublicFeed = (homes: PresentedListing[]): PresentedListing[] => homes.filter((h) => !h.portalOnly);

/** Something only Adam can settle. */
export type Task =
  | { kind: "held"; id: string; field: FactKey; value: FactValue | undefined; reason: Bilingual }
  | { kind: "missing"; id: string; since: string }
  | { kind: "changed"; id: string; field: FactKey; own: FactValue; was: FactValue | undefined; now: FactValue | undefined }
  | { kind: "twin"; id: string; twin: string }
  | { kind: "question"; id: string; question: Question }
  | { kind: "pictures"; id: string; count: number }
  /** The source has put in another picture, so what was done to the old one no longer fits. */
  | { kind: "versions"; id: string; media: string[] };

const street = (l: Listing) => `${l.address} ${l.city ?? ""}`.toLocaleLowerCase("sv").replace(/[^\p{L}\d]+/gu, " ").trim();

export function tasksOf(library: Library): Task[] {
  const all = records(library);
  const imported = new Map(all.filter((r) => r.source !== OWN && !r.stored.missingSince).map((r) => [street(r.stored.listing), r.stored.listing.id]));
  return all.flatMap(({ source, stored, edit, state }): Task[] => {
    const { listing } = stored;
    const { id } = listing;
    if (state === "missing") return [{ kind: "missing", id, since: stored.missingSince! }];
    if (state === "away") return [];
    const twin = source === OWN && state !== "hidden" ? imported.get(street(listing)) : undefined;
    return [
      ...(twin ? [{ kind: "twin" as const, id, twin }] : []),
      ...(edit.hidden ?? []).filter((h: Held) => !h.settled && edit.set?.[h.field] === undefined).map((h) => ({ kind: "held" as const, id, field: h.field, value: factOf(listing, h.field), reason: h.reason })),
      ...changedFacts(listing, edit).map((c) => ({ kind: "changed" as const, id, ...c })),
      ...(edit.questions ?? []).filter((q) => !q.answered).map((question) => ({ kind: "question" as const, id, question })),
      ...(outdated(library, edit.versions).length ? [{ kind: "versions" as const, id, media: outdated(library, edit.versions) }] : []),
      ...(edit.rooms && unplacedPictures(listing, edit).length ? [{ kind: "pictures" as const, id, count: unplacedPictures(listing, edit).length }] : []),
    ];
  });
}

/** Facts Adam has written himself where the source has said something new since. */
function changedFacts(listing: Listing, edit: ListingOverride) {
  if (!edit.base) return [];
  return FACT_KEYS.flatMap((field) => {
    const own = edit.set?.[field];
    if (own === undefined || !(field in edit.base!)) return [];
    const was = edit.base![field];
    const now = factOf(listing, field);
    return same(was, now) || same(own, now) ? [] : [{ field, own, was, now }];
  });
}

/** Writes one fact in Adam's layer and remembers what the source said just then. Undefined goes back to the source. */
export function editFact(listing: Listing, edit: ListingOverride, field: FactKey, value: FactValue | undefined, own = false): ListingOverride {
  const set: FactValues = { ...edit.set };
  const base: FactValues = { ...edit.base };
  delete set[field];
  delete base[field];
  const source = factOf(listing, field);
  if (value !== undefined && !same(value, source)) {
    set[field] = value;
    if (!own) (base as Record<string, unknown>)[field] = source ?? null;
  }
  return prune({ ...edit, set, base });
}

/** Empty parts of a layer are left out, so an untouched home has an empty layer. */
export function prune(edit: ListingOverride): ListingOverride {
  return Object.fromEntries(
    Object.entries(edit).filter(([, v]) => v !== undefined && !(typeof v === "object" && v !== null && Object.keys(v).length === 0)),
  ) as unknown as ListingOverride;
}
