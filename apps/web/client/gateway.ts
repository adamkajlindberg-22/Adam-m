import type { Circle, ClientCommand, Diary, Guest, Lead } from "@ljuset/domain";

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
  /** The address of a voice message or a picture. */
  file(id: string): string;
  sendForm(lead: Lead): Promise<"delivered" | "not-sent" | "wait">;
  askForLink(email: string): Promise<"sent" | "wait">;
  useKey(code: string, guest?: Guest): Promise<{ status: KeyResult; staff?: boolean }>;
  /** Hands the client a file with everything there is about them. */
  exportAll(): Promise<void>;
  leave(): Promise<void>;
  removeAll(): Promise<void>;
  /** Opens another page after something has changed who is signed in. */
  go(href: string): void;
  /** Missing in the test link, which has no address of its own to tie a passkey to. */
  passkeys?: PasskeyGateway;
}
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
