import type { AreaKey } from "../areas/near";
import type { LeadKind } from "../leads/gateway";
import type { DocumentAccess } from "../listings/types";
import type { AskedPicture, AskedView } from "../pictures/approval";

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

export const NOTICES = ["room", "answer", "viewing", "preview", "match"] as const;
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
  /** When the client agreed that questions to the concierge go to an AI service. Without it the sources answer alone. */
  aiAt?: string;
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

/** One question to the concierge and its answer, with the sources as they were then. */
export interface TalkTurn {
  id: string;
  question: string;
  answer: Answered;
  at: string;
}
/** As the concierge gave it. Kept whole, so that an old talk looks as it did. */
export interface Answered {
  text: string;
  sources: { kind: string; title: string; publisher?: string; url?: string; page?: number; date?: string; scanned?: boolean; listingId?: string; documentId?: string; ref: string }[][];
  parts: unknown[];
  next?: unknown;
  by: "ai" | "sources";
  listingId?: string;
  withheld?: number;
}
export interface Talk {
  id: string;
  personId: string;
  listingId?: string;
  startedAt: string;
  /** When the client sent it to Adam. What is said afterwards stays with the client. */
  sharedAt?: string;
  turns: TalkTurn[];
}

/** What a client is looking for. Whoever sees a home that fits is told, if they want to be. */
export interface Wish {
  id: string;
  personId: string;
  areas: AreaKey[];
  rooms?: number;
  livingArea?: number;
  price?: number;
  fee?: number;
  elevator?: boolean;
  outdoor?: boolean;
  createdAt: string;
}
/** `id` is the client. */
export interface Plan {
  id: string;
  /** Saved homes, by id. */
  saved: string[];
  numbers?: { down?: number; interest?: number; buyers?: number };
  /** Somewhere to measure from, such as work. */
  places: { name: string; lat: number; lng: number }[];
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
/** Adam asks the seller to look through the pictures, exactly as they will be shown. */
export interface PictureRequest {
  id: string;
  listingId: string;
  pictures: AskedPicture[];
  at: string;
  /** Only the seller's own copy brings the pictures along. */
  views?: AskedView[];
}
/** The seller's written answer about the pictures. Never changed afterwards: a new answer is a new row. */
export interface PictureAnswer {
  id: string;
  requestId: string;
  personId?: string;
  name: string;
  says: "yes" | "changes";
  /** What the seller wants changed, by the picture's id. */
  notes: Record<string, string>;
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
  /** The most the AI may cost in a calendar month, in kronor. Without it no AI is asked at all. */
  ai?: { monthly: number };
}

export type MessageKind = "pictures" | "match" | "signin" | "room" | "answer" | "viewing" | "preview" | "followup";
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
  pictureRequests: PictureRequest[];
  pictureAnswers: PictureAnswer[];
  previews: Preview[];
  messages: Message[];
  talks: Talk[];
  wishes: Wish[];
  plans: Plan[];
  rules: Rules;
}
export const emptyCircle = (): Circle => ({
  people: [], cards: [], keys: [], rooms: [], visits: [], diaries: [], feedback: [], observations: [], questions: [], applications: [], consents: [], pictureRequests: [], pictureAnswers: [], previews: [], messages: [], talks: [], wishes: [], plans: [], rules: {},
});

/** Who may open a document, from the widest circle to the narrowest. */
export const ACCESS_LEVELS: DocumentAccess[] = ["public", "viewing-guest", "member", "buyer"];
