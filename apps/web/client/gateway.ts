import type { Circle, ClientCommand, Diary, Guest, Lead, Receipt, TalkTurn } from "@ljuset/domain";
import type { Event } from "@ljuset/concierge";
import type { Locale } from "@ljuset/i18n";

export type Who = "none" | "client" | "staff";
export type KeyResult = "open" | "ask-name" | "unknown" | "spent" | "expired" | "paused" | "wait";

/** What a client's pages need from behind the door: the portal's own server, or the data store of the private test link. */
export interface ClientGateway {
  /** Known at once, without asking anyone. It decides what the header offers and gives no right to anything. */
  who(): Who;
  subscribe(changed: () => void): () => void;
  me(): Promise<Circle | undefined>;
  send(command: ClientCommand): Promise<Circle>;
  addPicture(file: File): Promise<Diary["pictures"][number]>;
  /** A photograph of a receipt, or the file the shop sent. */
  addReceipt(file: File): Promise<NonNullable<Receipt["file"]>>;
  /** The address of a voice message or a picture. */
  file(id: string): string;
  sendForm(lead: Lead): Promise<"delivered" | "not-sent" | "wait">;
  askForLink(email: string): Promise<"sent" | "wait">;
  useKey(code: string, guest?: Guest): Promise<{ status: KeyResult; staff?: boolean }>;
  /** One more opening of a home's page, counted without a name. Missing where nobody counts. */
  saw?(listingId: string): void;
  /** The whole address of the link a client passes on. */
  tipUrl(code: string, locale: Locale): string;
  /** Hands the client a file they have made themselves, such as the list of their receipts. */
  save(name: string, text: string): Promise<void>;
  /** Hands the client a file with everything there is about them. */
  exportAll(): Promise<void>;
  leave(): Promise<void>;
  removeAll(): Promise<void>;
  /** Whether an AI writes the answers right now, and if not, why. */
  askState(): Promise<AiState>;
  /** One question to the concierge. Its words come as they are written, and the whole turn when it is done. */
  ask(asked: Asked, tell: (event: Event) => void, signal: AbortSignal): Promise<{ turn: TalkTurn; state: AiState }>;
  /** Speech to text, where the browser's own is not the right way. */
  dictate?: Dictate;
  /** Opens another page after something has changed who is signed in. */
  go(href: string): void;
  /** Missing in the test link, which has no address of its own to tie a passkey to. */
  passkeys?: PasskeyGateway;
}
export type AiState = "on" | "no-consent" | "off" | "spent" | "enough";
export interface Asked {
  talkId: string;
  question: string;
  here?: string;
  locale: Locale;
}
/** Starts listening and gives back what stops it. */
export type Dictate = (o: { locale: Locale; heard(text: string, final: boolean): void; ended(failed: boolean): void }) => () => void;
export interface PasskeyGateway {
  possible(): boolean;
  list(): Promise<Passkey[]>;
  add(): Promise<Passkey[]>;
  remove(id: string): Promise<Passkey[]>;
  /** Signs in. Tells whether it was someone who works here. */
  enter(): Promise<{ staff: boolean }>;
}
export interface Passkey {
  id: string;
  name?: string;
  createdAt?: string;
}

export class ClientError extends Error {
  constructor(readonly code: "network" | "closed" | "input" | "large" | "file" | "wait") {
    super(code);
  }
}
