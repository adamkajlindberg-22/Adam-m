import { fetch } from "expo/fetch";
import * as passkeys from "react-native-passkeys";
import type { TalkTurn } from "@ljuset/domain";
import { upload } from "../phone/files";
import { AppError, type AiState, type Gateway, type LetIn, type Passkey, type Wrong } from "./gateway";

const BASE = process.env.EXPO_PUBLIC_PORTAL_URL ?? "";
const codes: Record<number, Wrong> = { 400: "input", 401: "closed", 403: "input", 404: "input", 410: "input", 413: "large", 415: "file", 429: "wait" };
const wrong = (status?: number) => new AppError(status === undefined ? "network" : (codes[status] ?? "trouble"));
const PATIENCE = 20_000;

let word: string | undefined;
const headers = (): Record<string, string> => ({ "x-ljuset-app": "1", ...(word ? { authorization: `Bearer ${word}` } : {}) });

interface Init {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
}
/** `also` are answers other than success that say something the app shows. */
async function ask(path: string, { method, body, signal }: Init = {}, also: number[] = []) {
  // A phone with one bar would otherwise wait for minutes.
  const own = new AbortController();
  const timer = setTimeout(() => own.abort(), PATIENCE);
  const res = await fetch(BASE + path, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: { ...headers(), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: signal ?? own.signal,
    credentials: "omit",
  }).catch(() => undefined);
  clearTimeout(timer);
  if (!res || (!res.ok && !also.includes(res.status))) throw wrong(res?.status);
  return res;
}
const letIn = ({ staff, token }: { staff?: boolean; token?: string }): LetIn => ({ staff: !!staff, ...(token ? { word: token } : {}) });

export const serverGateway: Gateway = {
  as: (next) => void (word = next),
  portal: async (locale, mine) => (await ask(mine ? `/api/me/portal/${locale}` : `/api/portal/${locale}`)).json(),
  me: async () => (await ask("/api/me")).json(),
  send: async (command) => (await ask("/api/me", { body: command })).json(),
  async upload(file) {
    const res = await upload(`${BASE}/api/me/${file.use}`, file.uri, file.type, headers()).catch(() => undefined);
    if (res?.status !== 200) throw wrong(res?.status);
    return (JSON.parse(res.body) as { file: string }).file;
  },
  look: async (code, locale) => (await ask("/api/key/look", { body: { code, locale } })).json(),
  async useKey(code, guest) {
    const said = (await (await ask("/api/key", { body: { code, guest } }, [410, 429])).json()) as { status: Awaited<ReturnType<Gateway["useKey"]>>["status"]; staff?: boolean; token?: string };
    return { status: said.status, ...letIn(said) };
  },
  askForLink: async (email) => ((await (await ask("/api/link", { body: { email } }, [429])).json()) as { status: "sent" | "wait" }).status,
  sendForm: async (lead) => ((await (await ask("/api/form", { body: lead }, [429])).json()) as { status: "delivered" | "not-sent" | "wait" }).status,
  saw: (listingId) => void ask("/api/seen", { body: { listingId } }).catch(() => {}),
  askState: async () => ((await (await ask("/api/ask")).json()) as { state: AiState }).state,
  async ask(asked, tell, signal) {
    const res = await ask("/api/ask", { body: asked, signal });
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let rest = "";
    for (;;) {
      const { value, done } = await reader.read().catch(() => ({ value: undefined, done: true }) as const);
      rest += value ? decoder.decode(value, { stream: true }) : "";
      const lines = rest.split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const event = JSON.parse(line) as Parameters<typeof tell>[0] | { type: "kept"; turn: TalkTurn; state: AiState } | { type: "failed"; why: Wrong };
        if (event.type === "kept") return { turn: event.turn, state: event.state };
        if (event.type === "failed") throw new AppError(event.why);
        tell(event);
      }
      if (done) throw new AppError("network");
    }
  },
  picture: (path, width) => `${BASE}/media/${path}-${width}.webp`,
  file: (id) => ({ uri: `${BASE}/api/fil/${id}`, headers: headers() }),
  page: (path) => `${BASE}${path}`,
  exportAll: async () => (await ask("/api/me/export")).text(),
  leave: async () => void (await ask("/api/me", { method: "DELETE" })),
  removeAll: async () => void (await ask("/api/me?all", { method: "DELETE" })),
  keepPhone: async (phone) => void (await ask("/api/me/device", { body: phone })),
  dropPhone: async () => void (await ask("/api/me/device", { method: "DELETE" })),
  passkeys: {
    possible: () => passkeys.isSupported(),
    list: async () => ((await (await ask("/api/passkey")).json()) as { passkeys: Passkey[] }).passkeys,
    async add() {
      const begun = (await (await ask("/api/passkey", { body: { do: "begin" } })).json()) as { challenge: string; options: Parameters<typeof passkeys.create>[0] };
      const response = await passkeys.create(begun.options);
      if (!response) throw new AppError("input");
      return ((await (await ask("/api/passkey", { body: { do: "add", challenge: begun.challenge, response } })).json()) as { passkeys: Passkey[] }).passkeys;
    },
    remove: async (id) => ((await (await ask(`/api/passkey?id=${encodeURIComponent(id)}`, { method: "DELETE" })).json()) as { passkeys: Passkey[] }).passkeys,
    async enter() {
      const begun = (await (await ask("/api/passkey", { body: { do: "ask" } })).json()) as { challenge: string; options: Parameters<typeof passkeys.get>[0] };
      const response = await passkeys.get(begun.options);
      if (!response) throw new AppError("input");
      return letIn((await (await ask("/api/passkey", { body: { do: "enter", challenge: begun.challenge, response } })).json()) as { staff: boolean; token?: string });
    },
  },
};
