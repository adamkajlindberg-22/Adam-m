import type { Listing } from "./types";

export interface Agent {
  id: string;
  name: string;
  title?: string;
  phone?: string;
  email?: string;
  office?: string;
  about: string[];
  bookingUrl?: string;
  portraitUrl?: string;
}

export interface SourceSnapshot {
  source: string;
  fetchedAt: string;
  agent: Agent;
  listings: Listing[];
}

/**
 * Every place listings can come from. Vitec Connect, the public page and manual entry
 * all return the same snapshot, so the rest of the portal never knows which one is in use.
 */
export interface ListingSource {
  readonly name: string;
  /** Everything the given agent has right now. Throws if the source cannot be read in full. */
  snapshot(agentId: string): Promise<SourceSnapshot>;
}
