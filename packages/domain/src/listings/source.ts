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
  /** Homes the source still lists but whose page made no sense. They stay as they were and are reported. */
  unreadable?: { id: string; message: string }[];
}

/**
 * Every place homes can be fetched from gives the same snapshot, so the rest of the portal never knows
 * which one is in use. Adam's public profile at Mäklarringen is the one behind it today.
 */
export interface ListingSource {
  readonly name: string;
  /** Everything the given agent has right now. Throws if the source cannot be read in full. */
  snapshot(agentId: string): Promise<SourceSnapshot>;
}
