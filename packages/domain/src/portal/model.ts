import type { KnowledgeLayer } from "../knowledge/types";
import type { Agent } from "../listings/source";
import type { Locked } from "../people/rights";
import type { ListingDocument, PresentedListing, RoomScene } from "../listings/types";
import type { Direction, Move } from "../pictures/direction";
import type { Cue } from "../pictures/film";

export interface Picture {
  id: string;
  path: string;
  widths: number[];
  width: number;
  height: number;
  /** How much of its width and height the label takes that is part of the picture itself, in percent. */
  mark?: [number, number];
  blur: string;
  alt: string;
  caption?: string;
  /** `ai` when a model has made part of it, which the label then says in so many words. */
  altered?: { what: string; ai?: boolean; original?: Picture };
}

/** A finished film, as the page needs it. */
export interface FilmView {
  id: string;
  path: string;
  type: "video/mp4" | "video/webm";
  seconds: number;
  cues: Cue[];
  /** The words lie in the picture, so they need not be shown over it as well. */
  drawn?: boolean;
  /** What stands on its pictures. Drawn into the film, and said beside it. */
  altered?: { what: string; ai: boolean }[];
}

export interface Room extends Omit<RoomScene, "media"> {
  pictures: Picture[];
}

/** A listing ready to show: every picture is our own copy, and what is unknown is absent. */
export interface Home extends Omit<PresentedListing, "media" | "rooms" | "walk" | "surroundings" | "hero" | "alt" | "altered" | "versions" | "direction" | "films"> {
  hero: Picture;
  heroFocus?: [number, number];
  roomCount?: number;
  walk: Room[];
  surroundings: Picture[];
  plan?: Picture;
  direction?: Omit<Direction, "shots">;
  /** The film as Adam has put it together. Without it the film goes through the rooms by itself. */
  shots?: { picture: Picture; move: Move }[];
  films?: { tall?: FilmView; wide?: FilmView };
  documents: ListingDocument[];
  /** Set on the short version, with how much more there is behind the door. */
  locked?: Locked;
  /** Set on a home that is not out for everyone, with when the preview ends. Empty for those who see it anyway. */
  early?: string;
}

export interface HomeSummary
  extends Pick<
    Home,
    "id" | "slug" | "status" | "headline" | "address" | "area" | "city" | "municipality" | "position" | "price" | "monthlyFee" | "livingArea" | "roomCount" | "floor" | "floors" | "builtYear" | "energyClass" | "hero" | "heroFocus" | "mandatoryExtras" | "balcony" | "patio" | "elevator" | "netDebt" | "operatingCost"
  > {
  gallery: Picture[];
  locked?: Locked;
  early?: string;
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
  /** What Adam has added to the knowledge base. Open to all, since it is general. */
  guide?: KnowledgeLayer;
}

/** Adam's own page at Booli. It is only ever linked to: the words there belong to those who wrote them. */
export const BOOLI_PROFILE = "https://www.booli.se/maklare/adam.lindberg";
