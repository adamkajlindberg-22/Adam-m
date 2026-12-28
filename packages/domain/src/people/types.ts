import type { AreaKey } from "../areas/near";
import type { LeadKind } from "../leads/gateway";
import type { DocumentAccess } from "../listings/types";
import type { AskedPicture, AskedView } from "../pictures/approval";
import type { Picture } from "../portal/model";

/** One person can have several of these at once. A resident has a home that Adam may one day sell. */
export type Role = "viewing" | "member" | "resident" | "seller" | "assistant" | "owner";
/** What Adam can switch on for an assistant. Removing clients and signing in others is never among them. */
export const STAFF_PARTS = ["homes", "clients", "viewings"] as const;
export type StaffPart = (typeof STAFF_PARTS)[number];

/** Why a person may see more of one home than others do. */
export interface HomeLink {
  id: string;
  as: "viewing" | "seller" | "buyer";
}

export const NOTICES = ["room", "answer", "viewing", "preview", "match", "sale", "reminder"] as const;
export type Notice = (typeof NOTICES)[number];
/** `push` reaches the app, and only whoever has it. */
export const CHANNELS = ["email", "sms", "push"] as const;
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
  /** The end of the link this person can pass on. A form that comes that way says so. */
  tip?: string;
  /** Has a book of value. The Studio is told that much and no more. Never written by hand. */
  book?: boolean;
  /** Has the app on a phone that may be told things. Never written by hand. */
  app?: boolean;
  /** Tries the app for Apple or Google. Is shown to Adam as anyone else, and counted nowhere. */
  trial?: boolean;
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
  /** Leads straight to the presentation Adam has made before the first meeting. */
  opens?: "presentation";
  /** A viewing's code hangs on a wall for everyone to scan, so it is kept to be shown again. */
  code?: string;
  listingId?: string;
  viewingId?: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  revokedAt?: string;
  /** Opens again and again until it expires. Only for those at Apple and Google who try the app before it is let in. */
  again?: boolean;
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
  kind: "question" | "viewing" | "valuation";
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
  /** Whose link it came through. */
  via?: string;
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

/** The words of a home as they stand on its page, frozen when the seller is asked. */
export interface AskedText {
  headline?: string;
  highlights: string[];
  description: string[];
  areaTexts: string[];
}
export interface TextRequest {
  id: string;
  listingId: string;
  words: AskedText;
  at: string;
}
/** The seller's written answer about the words. Never changed afterwards: a new answer is a new row. */
export interface TextAnswer {
  id: string;
  requestId: string;
  personId?: string;
  name: string;
  says: "yes" | "changes";
  note?: string;
  text: string;
  version: string;
  at: string;
}

/** One step on the way to a sold home. The seller ticks off their own and Adam the rest. */
export interface SaleStep {
  id: string;
  listingId: string;
  what: string;
  who: "adam" | "seller";
  /** A day, not a time. */
  on?: string;
  doneAt?: string;
  createdAt: string;
}
/** Adam's own words to the seller, for instance about a viewing. What a visitor has written to him is never passed on by itself. */
export interface SaleUpdate {
  id: string;
  listingId: string;
  text: string;
  /** The viewing it is about. */
  day?: string;
  at: string;
}
export interface SaleDay {
  day: string;
  signed: number;
  came: number;
  yes: number;
  maybe: number;
  no: number;
}
/** The interest in one home, counted and without names. `id` is the home. */
export interface SaleNumbers {
  id: string;
  /** Missing where nobody counts, such as in the test link. */
  views?: { all: number; week: number };
  saved: number;
  questions: number;
  days: SaleDay[];
  /** Buyers who look for a home like this one. */
  buyers: number;
}

/** A picture that belongs to one person and to nobody's home page. */
export interface OwnPicture {
  file: string;
  width: number;
  height: number;
}
/** What is known of a home when buyers are counted. What is not known never shuts anyone out. */
export interface Likeness {
  area?: AreaKey;
  rooms?: number;
  livingArea?: number;
  price?: number;
  fee?: number;
  elevator?: boolean;
  outdoor?: boolean;
}
export const INTAKE_PARTS = ["place", "light", "buyers", "reviews"] as const;
export type IntakePart = (typeof INTAKE_PARTS)[number];
export interface IntakeIdea {
  id: string;
  words: string;
  /** Adam's own picture, or one from a home on the portal as it was shown there, label and all. */
  own?: OwnPicture;
  shown?: { home: string; address: string; picture: Picture };
}
/** A presentation for someone who may want to sell, made before Adam comes to visit. */
export interface Intake extends Omit<Likeness, "price" | "fee"> {
  id: string;
  personId: string;
  address: string;
  position?: { lat: number; lng: number };
  floor?: number;
  builtYear?: number;
  greeting?: string;
  voice?: Voice;
  meeting?: string;
  plan?: OwnPicture;
  ideas: IntakeIdea[];
  steps: { what: string; when?: string }[];
  /** Approved words from clients, by their id. */
  quotes: string[];
  /** A home on the portal, to show what a finished presentation looks like. */
  example?: string;
  /** Parts Adam has left out. */
  without: IntakePart[];
  createdAt: string;
  sentAt?: string;
  openedAt?: string;
  /** Only for Adam. */
  outcome?: "won" | "lost";
  /** Counted when it is read, and only in the copy of the one it was made for. */
  buyers?: number;
}

/** The book of value: a home, what has been done to it and what it has cost. It belongs to whoever lives there. */
export interface Book {
  id: string;
  personId: string;
  address: string;
  area?: AreaKey;
  rooms?: number;
  livingArea?: number;
  builtYear?: number;
  /** Never shown to Adam, not even in a shared book. */
  money?: { bought?: number; boughtOn?: string; contributions?: number; loan?: number };
  /** When the owner let Adam see the home and what has been done to it. */
  sharedAt?: string;
  createdAt: string;
}
export interface BookEvent {
  id: string;
  bookId: string;
  what: string;
  on: string;
  by?: string;
  note?: string;
  pictures: OwnPicture[];
}
/** How the tax rules see a cost: something new, a repair that made the home better, or neither. */
export const RECEIPT_KINDS = ["new", "repair", "none"] as const;
export type ReceiptKind = (typeof RECEIPT_KINDS)[number];
export interface Receipt {
  id: string;
  bookId: string;
  eventId?: string;
  what: string;
  amount: number;
  on: string;
  kind: ReceiptKind;
  file?: { file: string; type: "image/webp" | "application/pdf"; width?: number; height?: number };
}
export interface Reminder {
  id: string;
  bookId: string;
  what: string;
  on: string;
  /** Comes back after this many months. */
  every?: number;
  toldAt?: string;
}

/** What Adam and Mäklarringen have decided. Nothing here has a value until they have. */
export interface Rules {
  /** When Mäklarringen said yes in writing to real clients in the portal. */
  approvedAt?: string;
  /** Previews exist only when this does. */
  preview?: { days: number };
  /** Months a person or a form is kept after the last sign of life. */
  keep?: { viewing?: number; client?: number; application?: number; book?: number };
  /** The most the AI may cost in a calendar month, in kronor. Without it no AI is asked at all. */
  ai?: { monthly: number };
  /** Adam wants the morning letter by e-mail. */
  morning?: boolean;
}

export type MessageKind = "pictures" | "text" | "sale" | "reminder" | "morning" | "match" | "signin" | "room" | "answer" | "viewing" | "preview" | "followup";
/** What would go out by e-mail, text message or to the app, where `to` is "app". Kept in the test version, where nothing is sent. */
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
  intakes: Intake[];
  steps: SaleStep[];
  updates: SaleUpdate[];
  textRequests: TextRequest[];
  textAnswers: TextAnswer[];
  /** Counted for the seller. The Studio counts for itself, except what nobody but the database can see. */
  sales: SaleNumbers[];
  books: Book[];
  bookEvents: BookEvent[];
  receipts: Receipt[];
  reminders: Reminder[];
  rules: Rules;
}
export const emptyCircle = (): Circle => ({
  people: [], cards: [], keys: [], rooms: [], visits: [], diaries: [], feedback: [], observations: [], questions: [], applications: [], consents: [], pictureRequests: [], pictureAnswers: [], previews: [], messages: [], talks: [], wishes: [], plans: [], intakes: [], steps: [], updates: [], textRequests: [], textAnswers: [], sales: [], books: [], bookEvents: [], receipts: [], reminders: [], rules: {},
});

/** Who may open a document, from the widest circle to the narrowest. */
export const ACCESS_LEVELS: DocumentAccess[] = ["public", "viewing-guest", "member", "buyer"];
