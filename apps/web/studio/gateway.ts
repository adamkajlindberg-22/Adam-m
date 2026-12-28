import type { Circle, Library, StaffCommand, StoredDocument, StoredPicture, StudioCommand } from "@ljuset/domain";
import type { PasskeyGateway } from "@/client/gateway";
import { passkeys } from "@/client/server";
import type { StudioWords } from "@ljuset/i18n/studio";
import { routesFor } from "@/lib/routes";

export type UploadKind = "photo" | "floorplan" | "document";
export type Uploaded = { id: string; picture?: StoredPicture; document?: StoredDocument };

/** Where the Studio's library lives. The portal's own server, or the data store of the private test link. */
export interface StudioGateway {
  load(): Promise<Library>;
  /** Carries out one command and gives back the library as it is afterwards. */
  send(command: StudioCommand): Promise<Library>;
  upload(file: File, kind: UploadKind): Promise<Uploaded>;
  /** Reads Mäklarringen's page now. Missing where nothing can. */
  fetchNow?(): Promise<Library>;
  leave?(): Promise<void>;
  /** Who is at work. */
  me: string;
  people(): Promise<Circle>;
  act(command: StaffCommand): Promise<Circle>;
  /** Keeps a spoken message to one client and gives back its name. */
  voice(client: string, sound: Blob): Promise<string>;
  /** The address of a voice message. */
  file(id: string): string;
  /** The whole address a key is sent as. */
  keyUrl(code: string, locale: "sv" | "en"): string;
  /** Only in the test link, where Adam can walk through a client's door himself. */
  tryKey?(code: string, locale: "sv" | "en"): void;
  /** Missing in the test link, which opens with Adam's Claude account. */
  security?: SecurityGateway;
}
export interface SecurityGateway {
  passkeys: PasskeyGateway;
  state(): Promise<{ phone: boolean }>;
  /** A new secret for an app on the phone. */
  beginPhone(): Promise<string>;
  showCode(code: string): Promise<"open" | "wrong" | "wait">;
  leaveOthers(): Promise<void>;
}

/** Carries the name of the message to show. */
export class StudioError extends Error {
  constructor(readonly code: keyof StudioWords["errors"]) {
    super(code);
  }
}

const codes: Record<number, StudioError["code"]> = { 400: "input", 401: "closed", 403: "forbidden", 413: "large", 415: "file" };
async function ask<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init }).catch(() => undefined);
  if (!res?.ok) throw new StudioError(codes[res?.status ?? 0] ?? "network");
  return res.json() as Promise<T>;
}

const post = (url: string, body: unknown) => ask<never>(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const factor = "/api/studio/factor";
export const serverSecurity: SecurityGateway = {
  passkeys,
  state: () => ask(factor),
  beginPhone: async () => (await ask<{ secret: string }>(factor, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: "begin" }) })).secret,
  async showCode(code) {
    const res = await fetch(factor, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => undefined);
    if (!res || ![200, 401, 429].includes(res.status)) throw new StudioError("network");
    return ((await res.json()) as { result?: "open" | "wrong" | "wait" }).result ?? "wrong";
  },
  leaveOthers: async () => void (await post(factor, { do: "others" })),
};

export const serverGateway = (me: string): StudioGateway => ({
  me,
  people: () => ask("/api/studio/circle"),
  act: (command) => post("/api/studio/circle", command),
  voice: async (client, sound) => (await ask<{ file: string }>(`/api/studio/voice?for=${encodeURIComponent(client)}`, { method: "POST", body: sound })).file,
  file: (id) => `/api/fil/${id}`,
  keyUrl: (code, locale) => location.origin + routesFor(locale).open(code),
  security: serverSecurity,
  load: () => ask("/api/studio"),
  send: (command) => post("/api/studio", command),
  upload: (file, kind) => ask(`/api/studio/file?kind=${kind}`, { method: "POST", body: file }),
  fetchNow: () => ask("/api/studio/sync", { method: "POST" }),
  leave: async () => void (await fetch("/api/studio/session", { method: "DELETE" })),
});
