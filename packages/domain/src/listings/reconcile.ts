import type { SourceSnapshot } from "./source";
import type { Listing, ListingOverride, PresentedListing } from "./types";

export interface StoredListing {
  listing: Listing;
  firstSeen: string;
  lastSeen: string;
  /** Set when the source stops listing it. The home is hidden and Adam is told; nothing is deleted. */
  missingSince?: string;
}

export interface Store {
  source: string;
  syncedAt: string;
  agent: SourceSnapshot["agent"];
  listings: StoredListing[];
}

export interface SyncReport {
  added: string[];
  changed: { id: string; fields: string[] }[];
  missing: string[];
  returned: string[];
  unchanged: number;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function changedFields(before: Listing, after: Listing): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof Listing>;
  return [...keys].filter((k) => !same(before[k], after[k])).sort();
}

/** Folds a full snapshot into what is already stored. Never removes a listing. */
export function reconcile(store: Store | undefined, snapshot: SourceSnapshot): { store: Store; report: SyncReport } {
  const now = snapshot.fetchedAt;
  const known = new Map(store?.listings.map((s) => [s.listing.id, s]));
  const report: SyncReport = { added: [], changed: [], missing: [], returned: [], unchanged: 0 };

  const listings: StoredListing[] = snapshot.listings.map((listing) => {
    const old = known.get(listing.id);
    known.delete(listing.id);
    if (!old) {
      report.added.push(listing.id);
      return { listing, firstSeen: now, lastSeen: now };
    }
    if (old.missingSince) report.returned.push(listing.id);
    const fields = changedFields(old.listing, listing);
    if (fields.length) report.changed.push({ id: listing.id, fields });
    else report.unchanged++;
    return { listing, firstSeen: old.firstSeen, lastSeen: now };
  });

  for (const gone of known.values()) {
    if (!gone.missingSince) report.missing.push(gone.listing.id);
    listings.push({ ...gone, missingSince: gone.missingSince ?? now });
  }
  return { store: { source: snapshot.source, syncedAt: now, agent: snapshot.agent, listings }, report };
}

/** Puts Adam's layer on top of the imported facts. */
export function present(listing: Listing, override?: ListingOverride): PresentedListing {
  const hidden = new Set<string>(override?.hidden?.map((h) => h.field));
  const merged = Object.fromEntries(Object.entries({ ...listing, ...override?.set }).filter(([k]) => !hidden.has(k))) as unknown as Listing;
  const known = new Set(listing.media.map((m) => m.id));
  return {
    ...merged,
    // Pictures the source has since removed drop out of the walk instead of leaving holes.
    walk: (override?.rooms ?? [])
      .map((r) => ({ ...r, media: r.media.filter((id) => known.has(id)) }))
      .filter((r) => r.media.length > 0),
    surroundings: (override?.surroundings ?? []).filter((id) => known.has(id)),
    hero: override?.hero && known.has(override.hero) ? override.hero : listing.media.find((m) => m.kind === "photo")?.id,
    heroFocus: override?.heroFocus,
    alt: override?.alt ?? {},
    altered: override?.altered ?? {},
    mandatoryExtras: override?.mandatoryExtras ?? [],
    portalOnly: override?.portalOnly ?? false,
  };
}

/** What visitors may see: nothing that has gone missing or been withdrawn. */
export function presentStore(store: Store, overrides: ListingOverride[]): PresentedListing[] {
  const byId = new Map(overrides.map((o) => [o.id, o]));
  return store.listings
    .filter((s) => !s.missingSince && s.listing.status !== "withdrawn")
    .map((s) => present(s.listing, byId.get(s.listing.id)));
}

/** The only way listings leave the portal for a public service. Portal-only homes are never included. */
export function forPublicFeed(listings: PresentedListing[]): PresentedListing[] {
  return listings.filter((l) => !l.portalOnly);
}
