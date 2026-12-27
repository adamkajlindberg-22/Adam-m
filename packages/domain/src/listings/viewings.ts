import type { Listing, Viewing } from "./types";

export function upcomingViewings(listing: Pick<Listing, "viewings">, now: Date): (Viewing & { start: string })[] {
  return listing.viewings
    .filter((v): v is Viewing & { start: string } => !!v.start && new Date(v.end ?? v.start) > now)
    .sort((a, b) => a.start.localeCompare(b.start));
}
