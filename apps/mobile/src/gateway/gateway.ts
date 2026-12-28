import type { Circle, ClientCommand, Guest, Lead, Picture, Portal, TalkTurn } from "@ljuset/domain";
import type { Event } from "@ljuset/concierge";
import type { Locale } from "@ljuset/i18n";
import type { Attached } from "../offline/queue";

export type KeyResult = "open" | "ask-name" | "unknown" | "spent" | "expired" | "paused" | "wait";
/** What stands on the door before a key is turned. */
export interface KeyPage {
  code: string;
  door: KeyResult;
  kind?: "personal" | "viewing" | "signin";
  name?: string;
  greeting?: string;
  behind?: { picture: Picture; focus?: [number, number] };
  home?: { slug: string; address: string };
  opens?: "presentation";
}
export type AiState = "on" | "no-consent" | "off" | "spent" | "enough";
export interface Asked {
  talkId: string;
  question: string;
  here?: string;
  locale: Locale;
}
export interface Passkey {
  id: string;
  name?: string;
  createdAt?: string;
}
/** Let in. `word` is missing for whoever works in the Studio, which is not in the app. */
export interface LetIn {
  staff: boolean;
  word?: string;
}
export interface Phone {
  token: string;
  platform: "ios" | "android";
}

/** Everything the app needs from the portal: the real one, or the one inside the version Adam can try without a phone. */
export interface Gateway {
  /** Who is asking from now on. */
  as(word?: string): void;
  /** `mine` asks for the homes as the client may see them, and otherwise for the short ones that anyone may see. */
  portal(locale: Locale, mine: boolean): Promise<Portal>;
  me(): Promise<Circle>;
  send(command: ClientCommand): Promise<Circle>;
  upload(file: Attached): Promise<string>;
  look(code: string, locale: Locale): Promise<KeyPage>;
  useKey(code: string, guest?: Guest): Promise<{ status: KeyResult } & Partial<LetIn>>;
  askForLink(email: string): Promise<"sent" | "wait">;
  sendForm(lead: Lead): Promise<"delivered" | "not-sent" | "wait">;
  saw(listingId: string): void;
  askState(): Promise<AiState>;
  ask(asked: Asked, tell: (event: Event) => void, signal: AbortSignal): Promise<{ turn: TalkTurn; state: AiState }>;
  picture(path: string, width: number): string;
  /** A picture, a receipt or a voice that only the client may have. */
  file(id: string): { uri: string; headers?: Record<string, string> };
  page(path: string): string;
  exportAll(): Promise<string>;
  leave(): Promise<void>;
  removeAll(): Promise<void>;
  keepPhone(phone: Phone): Promise<void>;
  dropPhone(): Promise<void>;
  /** Missing where there is no portal to tie a passkey to. */
  passkeys?: {
    possible(): boolean;
    list(): Promise<Passkey[]>;
    add(): Promise<Passkey[]>;
    remove(id: string): Promise<Passkey[]>;
    enter(): Promise<LetIn>;
  };
}

/** `trouble` is the portal's own fault, and may be over the next time. */
export type Wrong = "network" | "trouble" | "closed" | "input" | "large" | "file" | "wait";
export class AppError extends Error {
  constructor(readonly code: Wrong) {
    super(code);
  }
}
