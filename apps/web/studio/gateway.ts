import type { Circle, FilmAsked, Hidden, Library, Made, OwnPicture, Recipe, StaffCommand, StoredDocument, StoredPicture, StudioCommand } from "@ljuset/domain";
import type { PasskeyGateway } from "@/client/gateway";
import { passkeys } from "@/client/server";
import type { StudioWords } from "@ljuset/i18n/studio";
import { routesFor } from "@/lib/routes";
import type { TextPart } from "@ljuset/concierge";

export type UploadKind = "photo" | "floorplan" | "document";
export type Uploaded = { id: string; picture?: StoredPicture; document?: StoredDocument };

export interface Develop {
  of: string;
  recipe: Recipe;
  title?: string;
}
export interface WriteAsked {
  sheet: string;
  part: TextPart;
  wish?: string;
}
export interface AskModel {
  of: string;
  made: Omit<Made, "file" | "test">;
  hide?: Hidden[];
}
export type Developed = { id: string; library: Library };
/** Where the Studio's library lives. The portal's own server, or the data store of the private test link. */
export interface StudioGateway {
  load(): Promise<Library>;
  /** Carries out one command and gives back the library as it is afterwards. */
  send(command: StudioCommand): Promise<Library>;
  upload(file: File, kind: UploadKind): Promise<Uploaded>;
  /** Makes a new version of a picture from its original. */
  develop(asked: Develop): Promise<Developed>;
  /** Asks the picture model. It may also say that the money is spent or that the picture was no good. */
  askModel(asked: AskModel): Promise<Developed | { why: "spent" | "moved" }>;
  /** The address of what the model gave, which only the Studio may see. */
  result(id: string): string;
  /** Whether a model may write drafts now. Missing where there never is one. */
  canWrite?(): Promise<boolean>;
  /** Asks a model for a draft, from the facts on the sheet and nothing else. */
  write?(asked: WriteAsked): Promise<{ sv: string; en: string } | { why: "off" | "spent" }>;
  /** Keeps a film that this browser has made. */
  keepFilm(asked: FilmAsked, film: Blob): Promise<Developed>;
  /** The largest film that can be kept, in bytes. */
  mostFilm: number;
  /** The name of the picture model. Missing while the stand-in is used. */
  model?: string;
  /** Every picture of a home in one file. */
  exportUrl?(listingId: string): string;
  exportPictures?(listingId: string): Promise<{ name: string; blob: Blob }>;
  /** Reads Mäklarringen's page now. Missing where nothing can. */
  fetchNow?(): Promise<Library>;
  leave?(): Promise<void>;
  /** Who is at work. */
  me: string;
  people(): Promise<Circle>;
  act(command: StaffCommand): Promise<Circle>;
  /** Keeps a spoken message to one client and gives back its name. */
  voice(client: string, sound: Blob): Promise<string>;
  /** Keeps a floor plan or an idea for a picture in the presentation for one client. */
  intakePicture(client: string, file: File): Promise<OwnPicture>;
  /** The address of a voice message. */
  file(id: string): string;
  /** The whole address a key is sent as. */
  keyUrl(code: string, locale: "sv" | "en"): string;
  /** The whole address of a home's page, for a link or a code to photograph. */
  homeUrl(slug: string, locale: "sv" | "en"): string;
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

const codes: Record<number, StudioError["code"]> = { 400: "input", 401: "closed", 403: "forbidden", 413: "large", 415: "file", 422: "refused" };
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
  intakePicture: (client, file) => ask(`/api/studio/intake?for=${encodeURIComponent(client)}`, { method: "POST", body: file }),
  file: (id) => `/api/fil/${id}`,
  keyUrl: (code, locale) => location.origin + routesFor(locale).open(code),
  homeUrl: (slug, locale) => location.origin + routesFor(locale).home(slug),
  security: serverSecurity,
  load: () => ask("/api/studio"),
  send: (command) => post("/api/studio", command),
  upload: (file, kind) => ask(`/api/studio/file?kind=${kind}`, { method: "POST", body: file }),
  develop: (asked) => post("/api/studio/picture", { do: "develop", ...asked }),
  async askModel(asked) {
    const res = await fetch("/api/studio/picture", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: "ask", ...asked }) }).catch(() => undefined);
    if (res?.status === 409) return { why: ((await res.json()) as { why: "spent" | "moved" }).why };
    if (!res?.ok) throw new StudioError(codes[res?.status ?? 0] ?? "network");
    return res.json() as Promise<Developed>;
  },
  canWrite: async () => (await ask<{ can: boolean }>("/api/studio/write")).can,
  async write(asked) {
    const res = await fetch("/api/studio/write", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(asked) }).catch(() => undefined);
    if (res?.status === 409) return { why: ((await res.json()) as { why: "off" | "spent" }).why };
    if (!res?.ok) throw new StudioError(codes[res?.status ?? 0] ?? "network");
    return res.json() as Promise<{ sv: string; en: string }>;
  },
  // The line about the film comes first. A line break inside it is written as two letters, so the first real one ends it.
  keepFilm: (asked, film) => ask("/api/studio/film", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Blob([JSON.stringify(asked), "\n", film]) }),
  mostFilm: 100e6,
  result: (id) => `/api/studio/result/${id}`,
  exportUrl: (id) => `/api/studio/export/${id}`,
  fetchNow: () => ask("/api/studio/sync", { method: "POST" }),
  leave: async () => void (await fetch("/api/studio/session", { method: "DELETE" })),
});
