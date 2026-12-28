import type { AssociationReport } from "../association/types";
import type { Direction } from "../pictures/direction";
import type { FactKey, FactValues } from "./facts";

/**
 * A fact the source does not give is left out. The interface then leaves the field out too;
 * nothing in the portal may fill a gap with an estimate.
 */
export interface MediaItem {
  id: string;
  /** Address at the source. Only the importer uses it: the portal always serves its own copy. */
  sourceUrl: string;
  order: number;
  kind: "photo" | "floorplan";
  caption?: string;
}

export interface Viewing {
  id: string;
  /** ISO instants. The importer has already resolved the source's wall clock time to Stockholm time. */
  start?: string;
  end?: string;
  note?: string;
  bookable: boolean;
  bookingUrl?: string;
}

export type DocumentKind = "description" | "annual-report" | "statutes" | "economic-plan" | "energy" | "inspection" | "other";
/**
 * Who may open a document, checked in the database: anyone, whoever sees the whole presentation, members only,
 * or the buyer Adam has pointed out.
 */
export type DocumentAccess = "public" | "viewing-guest" | "member" | "buyer";

export interface ListingDocument {
  id: string;
  name: string;
  kind: DocumentKind;
  url: string;
  access: DocumentAccess;
  changedAt?: string;
  /** The address is our own copy, which opens even when the source is down. */
  own?: boolean;
  /** The portal has read the text of this very version, so the concierge can search it. */
  read?: boolean;
  /** The key figures, when this is an annual report that the portal has read. */
  report?: AssociationReport;
}

export type ListingStatus = "coming" | "for-sale" | "bidding" | "reserved" | "sold" | "withdrawn";

export interface Association {
  name?: string;
  orgNumber?: string;
  website?: string;
  ownsLand?: string;
  homes?: number;
  rentals?: number;
  premises?: number;
  transferFee?: number;
  pledgeFee?: number;
  acceptsLegalEntity?: string;
  acceptsSharedOwnership?: string;
  /** "Äkta" or "Oäkta": decides how the owner is taxed. */
  taxStatus?: "genuine" | "non-genuine";
  about?: string;
  renovations?: string;
  parking?: string;
  insurance?: string;
  sharedSpaces?: string;
  feeInformation?: string;
  broadband?: string;
  other?: string;
}

export interface Listing {
  id: string;
  slug: string;
  sourceUrl: string;
  status: ListingStatus;
  address: string;
  area?: string;
  city?: string;
  municipality?: string;
  position?: { lat: number; lng: number };

  price?: number;
  monthlyFee?: number;
  feeIncludes?: string;
  operatingCost?: number;
  operatingCostParts?: { label: string; amount: number }[];
  operatingCostNote?: string;
  household?: number;

  livingArea?: number;
  areaSource?: string;
  rooms?: number;
  bedrooms?: string;
  floor?: number;
  floors?: number;
  elevator?: boolean;
  balcony?: boolean;
  patio?: boolean;
  outdoorNote?: string;
  parkingNote?: string;

  tenure?: string;
  buildingType?: string;
  builtYear?: number;
  heating?: string;
  ventilation?: string;
  windows?: string;
  broadband?: string;
  otherBuildings?: string;
  renovations?: string;
  energyClass?: string;
  energyUse?: number;
  energyUseKind?: "primary" | "consumption";
  energyDeclaredAt?: string;

  shareInAssociation?: number;
  netDebt?: number;
  netDebtNote?: string;
  apartmentNumber?: string;
  association?: Association;

  headline?: string;
  highlights: string[];
  description: string[];
  areaTexts: { kind: "service" | "about" | "transport" | "other" | "parking"; text: string }[];

  media: MediaItem[];
  documents: ListingDocument[];
  viewings: Viewing[];
}

/** A room as the visitor walks through it. */
export interface RoomScene {
  id: string;
  label: string;
  media: string[];
  /** Where the room sits in the floor plan, in percent of the image: x, y, width, height. */
  plan?: [number, number, number, number][];
}

/** Words the Studio shows to Adam, in both languages. */
export interface Bilingual {
  sv: string;
  en: string;
}

/** Something in the listing that only Adam knows. */
export interface Question extends Bilingual {
  id: string;
  /** The pictures it is about. */
  media?: string[];
  /** The fact that settles it, or else the part of the home where Adam can. */
  field?: FactKey;
  section?: "pictures" | "documents";
  answered?: boolean;
  answer?: string;
}

/** A source value taken off the page until Adam has answered. */
export interface Held {
  field: FactKey;
  /** Fields that only make sense together with this one, such as the parts of a sum. */
  also?: (keyof Listing)[];
  reason: Bilingual;
  /** Adam has looked at it and wants it to stay off the page. */
  settled?: boolean;
}

/**
 * Adam's own layer. The import never writes here, and what stands here wins over the source.
 */
export interface ListingOverride {
  id: string;
  hero?: string;
  /** Point of interest in the hero, in percent, so the crop works on a phone too. */
  heroFocus?: [number, number];
  rooms?: RoomScene[];
  surroundings?: string[];
  alt?: Record<string, string>;
  /** Pictures that need a visible label, with what was changed. */
  altered?: Record<string, { what: string; originalId?: string }>;
  /** Which version is shown in place of a picture, by the picture's id. Its label comes with it and is not written here. */
  versions?: Record<string, string>;
  /** Versions that are not shown until the seller has seen them, by the picture's id. */
  waiting?: Record<string, string>;
  /** The seller's answer about the pictures that Adam has already taken care of. */
  seenAnswer?: string;
  /** The same for the words. */
  seenText?: string;
  /** Order, light and movement of the presentation. */
  direction?: Direction;
  /** The films that are shown, one for tall screens and one for wide. */
  films?: { tall?: string; wide?: string };
  /** What Adam vouches for in his texts, by the sentence it stands in. */
  vouched?: Record<string, Vouch>;
  mandatoryExtras?: { label: string; monthly: number }[];
  hidden?: Held[];
  /** Adam's own values, by fact. */
  set?: FactValues;
  /** What the source said when he wrote them. If it says something else later, he is asked to look again. */
  base?: FactValues;
  /** Pictures and documents Adam has added himself. */
  pictures?: MediaItem[];
  documents?: ListingDocument[];
  /** Who may open the source's documents, where Adam wants something else than usual. */
  access?: Record<string, DocumentAccess>;
  viewings?: Viewing[];
  position?: { lat: number; lng: number };
  /** English for his own texts, by the Swedish sentence. */
  english?: Record<string, string>;
  visibility?: Visibility;
  /** What Adam decided when the source stopped listing the home. Holds only for that disappearance. */
  afterSource?: { as: "sold" | "away"; since: string };
  questions?: Question[];
  /** Asked for before a home that Adam entered himself is shown to anyone. */
  sellerApprovedAt?: string;
  /** Only ever shown in the portal. Must never be sent to a public listing service. */
  portalOnly?: boolean;
}

/** How Adam knows something that no fact or document says. */
export interface Vouch {
  /** What he builds it on, such as a receipt or that he has measured it himself. */
  how: string;
  at: string;
}

/** `draft` is only seen in the Studio. `hidden` is a home the source lists but Adam wants off the portal. */
export type Visibility = "open" | "hidden" | "draft";

export interface PresentedListing extends Listing {
  /** The rooms in the order one walks through them. `rooms` stays the number of rooms. */
  walk: RoomScene[];
  surroundings: string[];
  hero?: string;
  heroFocus?: [number, number];
  alt: Record<string, string>;
  altered: Record<string, { what: string; originalId?: string }>;
  versions: Record<string, string>;
  direction: Direction;
  films: { tall?: string; wide?: string };
  mandatoryExtras: { label: string; monthly: number }[];
  portalOnly: boolean;
  /** Entered by Adam, so there is no page at the source to link to. */
  own: boolean;
}
