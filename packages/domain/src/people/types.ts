import type { LeadKind } from "../leads/gateway";
import type { DocumentAccess } from "../listings/types";

/** One person can have several of these at once. */
export type Role = "viewing" | "member" | "seller" | "assistant" | "owner";
/** What Adam can switch on for an assistant. Removing clients and signing in others is never among them. */
export const STAFF_PARTS = ["homes", "clients", "viewings"] as const;
export type StaffPart = (typeof STAFF_PARTS)[number];

/** Why a person may see more of one home than others do. */
export interface HomeLink {
  id: string;
  as: "viewing" | "seller" | "buyer";
}

export const NOTICES = ["room", "answer", "viewing", "preview"] as const;
export type Notice = (typeof NOTICES)[number];
/** Push comes with the app in stage 7. */
export const CHANNELS = ["email", "sms"] as const;
export type Channel = (typeof CHANNELS)[number];
export type Notices = Record<Notice, Channel[]>;

export interface Person {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  language: "sv" | "en";
  /** `leaving` is removed for good after a short while, so that a slip can be undone. */
  state: "active" | "paused" | "leaving";
  leavingAt?: string;
  roles: Role[];
  parts?: StaffPart[];
  homes: HomeLink[];
  notices: Notices;
  /** Asked for by itself. An account never requires it. */
  marketingAt?: string;
  createdAt: string;
  seenAt?: string;
}

/** Adam's own card about a client. The client never sees it. */
export interface ClientCard {
  id: string;
  wishes?: string;
  note?: string;
  next?: { what: string; on?: string };
}

export interface Key {
  id: string;
  /** `signin` is a link asked for at the door. It lives for minutes and works once. */
  kind: "personal" | "viewing" | "signin";
  /** The code itself is never kept for a person's key. Whoever reads the database cannot use it. */
  hash: string;
  personId?: string;
  greeting?: string;
  /** A viewing's code hangs on a wall for everyone to scan, so it is kept to be shown again. */
  code?: string;
  listingId?: string;
  viewingId?: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  revokedAt?: string;
}

export interface Voice {
  file: string;
  seconds: number;
}
export interface RoomHome {
  id: string;
  comment?: string;
  voice?: Voice;
  addedAt: string;
}
/** A client's private room: the homes Adam has chosen, with his words. `id` is the client. */
export interface ClientRoom {
  id: string;
  greeting?: string;
  homes: RoomHome[];
}

/** One client at one viewing. */
export interface Visit {
  id: string;
  personId: string;
  listingId: string;
  viewingId?: string;
  start?: string;
  createdAt: string;
  checkedInAt?: string;
  cancelledAt?: string;
}
export const CHECKS = ["sound", "light", "water", "bathroom", "windows", "stairs", "storage", "signal"] as const;
export type Check = (typeof CHECKS)[number];
/** The client's own notes. Neither Adam nor an assistant can read them. `id` is the visit. */
export interface Diary {
  id: string;
  personId: string;
  notes?: string;
  checks: Check[];
  pictures: { file: string; width: number; height: number }[];
}
export type Interest = "yes" | "maybe" | "no";
/** What the client wants Adam to know after the viewing. `id` is the visit. */
export interface Feedback {
  id: string;
  personId: string;
  interest: Interest;
  text?: string;
  at: string;
}
/** What Adam writes about a prospect at the viewing. `id` is the visit. */
export interface Observation {
  id: string;
  note?: string;
  interest?: Interest;
  followedUpAt?: string;
}

export interface ClientQuestion {
  id: string;
  personId: string;
  listingId?: string;
  kind: "question" | "viewing";
  text: string;
  at: string;
  answer?: string;
  answeredAt?: string;
}
/** A form sent by someone who has no account. */
export interface Application {
  id: string;
  kind: LeadKind;
  name: string;
  contact: string;
  message?: string;
  listingId?: string;
  marketing: boolean;
  at: string;
  handledAt?: string;
}

/** A seller's written yes or no to a preview. Never changed afterwards: a new answer is a new row. */
export interface SellerConsent {
  id: string;
  listingId: string;
  personId?: string;
  name: string;
  says: "yes" | "no";
  how: "portal" | "paper";
  /** The very words the seller said yes to, and their version. */
  text: string;
  version: string;
  at: string;
}
export interface Preview {
  id: string;
  listingId: string;
  from: string;
  until: string;
  /** Empty means every member. */
  chosen: string[];
  consentId: string;
  stoppedAt?: string;
}

/** What Adam and Mäklarringen have decided. Nothing here has a value until they have. */
export interface Rules {
  /** When Mäklarringen said yes in writing to real clients in the portal. */
  approvedAt?: string;
  /** Previews exist only when this does. */
  preview?: { days: number };
  /** Months a person or a form is kept after the last sign of life. */
  keep?: { viewing?: number; client?: number; application?: number };
}

export type MessageKind = "signin" | "room" | "answer" | "viewing" | "preview" | "followup";
/** What would go out by e-mail or text message. Kept in the test version, where nothing is sent. */
export interface Message {
  id: string;
  personId: string;
  kind: MessageKind;
  channel: Channel;
  to: string;
  listingId?: string;
  /** Adam's own words, or the code of a sign-in link. */
  text?: string;
  at: string;
  sentAt?: string;
}

/** Everything about people. Each reader gets only the part the database lets through. */
export interface Circle {
  people: Person[];
  cards: ClientCard[];
  keys: Key[];
  rooms: ClientRoom[];
  visits: Visit[];
  diaries: Diary[];
  feedback: Feedback[];
  observations: Observation[];
  questions: ClientQuestion[];
  applications: Application[];
  consents: SellerConsent[];
  previews: Preview[];
  messages: Message[];
  rules: Rules;
}
export const emptyCircle = (): Circle => ({
  people: [], cards: [], keys: [], rooms: [], visits: [], diaries: [], feedback: [], observations: [], questions: [], applications: [], consents: [], previews: [], messages: [], rules: {},
});

/** Who may open a document, from the widest circle to the narrowest. */
export const ACCESS_LEVELS: DocumentAccess[] = ["public", "viewing-guest", "member", "buyer"];
