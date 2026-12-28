import type { Library, StoredDocument, StoredPicture, StudioCommand } from "@ljuset/domain";
import type { StudioWords } from "@ljuset/i18n/studio";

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
}

/** Carries the name of the message to show. */
export class StudioError extends Error {
  constructor(readonly code: keyof StudioWords["errors"]) {
    super(code);
  }
}

const codes: Record<number, StudioError["code"]> = { 400: "input", 401: "closed", 413: "large", 415: "file" };
async function ask<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init }).catch(() => undefined);
  if (!res?.ok) throw new StudioError(codes[res?.status ?? 0] ?? "network");
  return res.json() as Promise<T>;
}

export const serverGateway: StudioGateway = {
  load: () => ask("/api/studio"),
  send: (command) => ask("/api/studio", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(command) }),
  upload: (file, kind) => ask(`/api/studio/file?kind=${kind}`, { method: "POST", body: file }),
  fetchNow: () => ask("/api/studio/sync", { method: "POST" }),
  leave: async () => void (await fetch("/api/studio/session", { method: "DELETE" })),
};
