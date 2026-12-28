"use client";
import type { TalkTurn } from "@ljuset/domain";
import { routesFor } from "@/lib/routes";
import { ClientError, type AiState, type ClientGateway, type Passkey, type Who } from "./gateway";

const codes: Record<number, ClientError["code"]> = { 400: "input", 401: "closed", 404: "closed", 413: "large", 415: "file", 429: "wait" };
/** `also` are answers other than success that say something the page shows. */
async function ask(url: string, init: RequestInit = {}, also: number[] = []): Promise<Response> {
  const res = await fetch(url, { cache: "no-store", ...init }).catch(() => undefined);
  if (!res || (!res.ok && !also.includes(res.status))) throw new ClientError(codes[res?.status ?? 0] ?? "network");
  return res;
}
export const json = (body: unknown, method = "POST"): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const listeners = new Set<() => void>();
const hint = (): Who => {
  const found = /(?:^|; )who=(client|staff)/.exec(document.cookie)?.[1];
  return (found as Who | undefined) ?? "none";
};
const changed = () => listeners.forEach((l) => l());
const forgetHint = () => {
  document.cookie = "who=; path=/; max-age=0";
  changed();
};

const handOver = (name: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

/** The browser's half of a passkey is only fetched by whoever uses one. */
const half = () => import("@simplewebauthn/browser");
export const passkeys = {
  possible: () => typeof window !== "undefined" && typeof window.PublicKeyCredential === "function",
  list: async () => ((await (await ask("/api/passkey")).json()) as { passkeys: Passkey[] }).passkeys,
  async add() {
    const begun = (await (await ask("/api/passkey", json({ do: "begin" }))).json()) as { challenge: string; options: never };
    const response = await (await half()).startRegistration({ optionsJSON: begun.options });
    return ((await (await ask("/api/passkey", json({ do: "add", challenge: begun.challenge, response }))).json()) as { passkeys: Passkey[] }).passkeys;
  },
  remove: async (id: string) => ((await (await ask(`/api/passkey?id=${encodeURIComponent(id)}`, { method: "DELETE" })).json()) as { passkeys: Passkey[] }).passkeys,
  async enter() {
    const begun = (await (await ask("/api/passkey", json({ do: "ask" }))).json()) as { challenge: string; options: never };
    const response = await (await half()).startAuthentication({ optionsJSON: begun.options });
    return (await (await ask("/api/passkey", json({ do: "enter", challenge: begun.challenge, response }))).json()) as { staff: boolean };
  },
};

export const serverGateway: ClientGateway = {
  who: hint,
  subscribe(l) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  async me() {
    try {
      return await (await ask("/api/me")).json();
    } catch (e) {
      // The session has ended somewhere else, so the page stops saying that someone is signed in.
      if (e instanceof ClientError && e.code === "closed") forgetHint();
      return undefined;
    }
  },
  send: async (command) => (await ask("/api/me", json(command))).json(),
  addPicture: async (file) => (await ask("/api/me/picture", { method: "POST", body: file })).json(),
  addReceipt: async (file) => (await ask("/api/me/receipt", { method: "POST", body: file })).json(),
  file: (id) => `/api/fil/${id}`,
  sendForm: async (lead) => (await (await ask("/api/form", json(lead), [429])).json()).status,
  askForLink: async (email) => (await (await ask("/api/link", json({ email }), [429])).json()).status,
  useKey: async (code, guest) => (await ask("/api/key", json({ code, guest }), [410, 429])).json(),
  // A page left at once still counts, and one that cannot be counted is nothing to tell anyone about.
  saw: (listingId) => void fetch("/api/seen", { ...json({ listingId }), keepalive: true }).catch(() => {}),
  tipUrl: (code, locale) => location.origin + routesFor(locale).tip(code),
  save: async (name, text) => handOver(name, new Blob([text], { type: "text/csv;charset=utf-8" })),
  exportAll: async () => handOver("ljuset-hemma.json", await (await ask("/api/me/export")).blob()),
  async leave() {
    await ask("/api/me", { method: "DELETE" });
    changed();
  },
  async removeAll() {
    await ask("/api/me?all", { method: "DELETE" });
    changed();
  },
  askState: async () => ((await (await ask("/api/ask")).json()) as { state: AiState }).state,
  async ask(asked, tell, signal) {
    const res = await ask("/api/ask", { ...json(asked), signal });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { value, done } = await reader.read().catch(() => ({ value: undefined, done: true }) as const);
      rest += value ?? "";
      const lines = rest.split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const event = JSON.parse(line) as Parameters<typeof tell>[0] | { type: "kept"; turn: TalkTurn; state: AiState } | { type: "failed"; why: "wait" | "network" };
        if (event.type === "kept") return { turn: event.turn, state: event.state };
        if (event.type === "failed") throw new ClientError(event.why);
        tell(event);
      }
      if (done) throw new ClientError("network");
    }
  },
  // A whole new page, so that nothing the last one knew about someone else is left.
  go: (href) => location.assign(href),
  passkeys,
};
