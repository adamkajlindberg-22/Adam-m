import type { Agent } from "../listings/source";
import type { ListingDocument, PresentedListing, RoomScene } from "../listings/types";

export interface Picture {
  id: string;
  path: string;
  widths: number[];
  width: number;
  height: number;
  blur: string;
  alt: string;
  caption?: string;
  altered?: { what: string; original?: Picture };
}

export interface Room extends Omit<RoomScene, "media"> {
  pictures: Picture[];
}

/** A listing ready to show: every picture is our own copy, and what is unknown is absent. */
export interface Home extends Omit<PresentedListing, "media" | "rooms" | "walk" | "surroundings" | "hero" | "alt" | "altered"> {
  hero: Picture;
  heroFocus?: [number, number];
  roomCount?: number;
  walk: Room[];
  surroundings: Picture[];
  plan?: Picture;
  documents: ListingDocument[];
}

export interface HomeSummary
  extends Pick<
    Home,
    "id" | "slug" | "status" | "headline" | "address" | "area" | "city" | "municipality" | "position" | "price" | "monthlyFee" | "livingArea" | "roomCount" | "floor" | "floors" | "builtYear" | "energyClass" | "hero" | "heroFocus" | "mandatoryExtras" | "balcony" | "patio" | "elevator" | "netDebt" | "operatingCost"
  > {
  gallery: Picture[];
}

export interface Shot {
  picture: Picture;
  focus: [number, number];
  zoom?: number;
}

export interface EntranceView {
  lights: Record<"dawn" | "day" | "dusk" | "night", Shot & { place: string }>;
  threshold: { home: HomeSummary; from: Picture; door: [number, number, number, number]; to: Picture; toFocus: [number, number] };
  rooms: { front: Picture; back: Picture; facts: ("price" | "size" | "place")[] }[];
}

export interface AgentView extends Omit<Agent, "portraitUrl"> {
  portrait?: Picture;
  quotes: { id: string; text: string; author: string }[];
}

/** The portal as the pages with many homes need it: enough for a card, and nothing that only a home's own page shows. */
export interface Cards extends Omit<Portal, "homes"> {
  homes: HomeSummary[];
}

export interface Portal {
  homes: Home[];
  agent?: AgentView;
  entrance?: EntranceView;
  syncedAt?: string;
}
