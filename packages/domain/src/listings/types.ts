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
/** Who may open a document. Checked in the database from stage 3, not only in the interface. */
export type DocumentAccess = "public" | "viewing-guest" | "member" | "buyer";

export interface ListingDocument {
  id: string;
  name: string;
  kind: DocumentKind;
  url: string;
  access: DocumentAccess;
  changedAt?: string;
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

/**
 * Adam's own layer. The import never writes here, and what stands here wins over the source.
 * `hidden` takes a doubtful source value off the page until Adam has answered; `reason` tells why.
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
  mandatoryExtras?: { label: string; monthly: number }[];
  hidden?: { field: keyof Listing; reason: string }[];
  set?: Partial<Pick<Listing, "headline" | "highlights" | "description" | "status">>;
  /** Only ever shown in the portal. Must never be sent to a public listing service. */
  portalOnly?: boolean;
}

export interface PresentedListing extends Listing {
  /** The rooms in the order one walks through them. `rooms` stays the number of rooms. */
  walk: RoomScene[];
  surroundings: string[];
  hero?: string;
  heroFocus?: [number, number];
  alt: Record<string, string>;
  altered: Record<string, { what: string; originalId?: string }>;
  mandatoryExtras: { label: string; monthly: number }[];
  portalOnly: boolean;
}
