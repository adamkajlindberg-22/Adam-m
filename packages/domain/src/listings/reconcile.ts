import { same } from "../same";
import type { SourceSnapshot } from "./source";
import type { Listing } from "./types";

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
  /** Only from the source that carries his profile. */
  agent?: SourceSnapshot["agent"];
  listings: StoredListing[];
}

export interface SyncReport {
  added: string[];
  changed: { id: string; fields: string[] }[];
  missing: string[];
  returned: string[];
  unchanged: number;
  unreadable?: { id: string; message: string }[];
}

function changedFields(before: Listing, after: Listing): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof Listing>;
  return [...keys].filter((k) => !same(before[k], after[k])).sort();
}

/** Folds a full snapshot into what that source has already given. Never removes a listing. */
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

  if (snapshot.unreadable?.length) report.unreadable = snapshot.unreadable;
  for (const { id } of snapshot.unreadable ?? []) {
    const old = known.get(id);
    known.delete(id);
    if (old) listings.push(old);
  }
  for (const gone of known.values()) {
    if (!gone.missingSince) report.missing.push(gone.listing.id);
    listings.push({ ...gone, missingSince: gone.missingSince ?? now });
  }
  return { store: { source: snapshot.source, syncedAt: now, agent: snapshot.agent, listings }, report };
}
