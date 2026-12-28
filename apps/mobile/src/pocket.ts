import { emptyCircle, upcomingViewings, type Circle, type Guest, type Home, type Portal } from "@ljuset/domain";
import type { Locale } from "@ljuset/i18n";
import { AppError, type Gateway, type LetIn, type Phone } from "./gateway/gateway";
import { add, flush, isLocal, renamed, shown, type Attached, type Doing, type Item, type Outcome, type Queue } from "./offline/queue";

/** What the phone has to offer. The tests have a simpler one. */
export interface Pockets {
  store: { read<T>(name: string): Promise<T | undefined>; write(name: string, value: unknown): Promise<void>; drop(name: string): Promise<void> };
  safe: { readWord(): Promise<string | undefined>; keepWord(word: string): Promise<void>; dropWord(): Promise<void> };
  files: { dropMine(name: string): void; dropEverything(): void; keepHomes(wanted: { key: string; url: string }[], stop: () => boolean): Promise<void> };
  now(): string;
}
export interface State {
  /** What was kept has been read, so the first screen can be shown. */
  ready: boolean;
  signedIn: boolean;
  /** Everything about the client with their own latest on top, and nothing about anyone else. */
  circle: Circle;
  portal?: Portal;
  /** The portal has answered since the app was opened. */
  fresh: boolean;
  /** Undefined until it has been tried. */
  online?: boolean;
  /** How many things wait to be sent. */
  waiting: number;
  /** What the portal said no to, until the client has seen it. */
  refused: Item[];
  saved: string[];
}
interface KeptMe {
  circle: Circle;
  /** The client's own pictures that lie in the phone, by what the portal calls them. */
  own: Record<string, string>;
}
interface KeptPortal {
  of: string;
  portal: Portal;
}
const LOCALES: Locale[] = ["sv", "en"];
const nothing = emptyCircle();
const why = (error: unknown): Outcome => {
  const code = error instanceof AppError ? error.code : "trouble";
  return code === "network" || code === "wait" ? "later" : code === "closed" || code === "trouble" ? code : "refused";
};
/** Large enough for any phone, and small enough to keep a few homes of. */
export const KEPT_WIDTH = 960;
const MOST_KEPT = 12;

/** Everything the app knows and does, apart from how it looks. One for the whole app. */
export class Pocket {
  #state: State = { ready: false, signedIn: false, circle: nothing, fresh: false, waiting: 0, refused: [], saved: [] };
  #listeners = new Set<() => void>();
  #locale: Locale = "sv";
  #word?: string;
  #answer: Circle = nothing;
  #own: Record<string, string> = {};
  #queue: Queue = [];
  /** What the portal has called the files that were sent. A form may still be open with the phone's name for one. */
  #names = new Map<string, string>();
  #sending?: string;
  #saved: string[] = [];
  #flushing?: Promise<void>;
  #keeping = 0;
  constructor(
    readonly gateway: Gateway,
    readonly phone: Pockets,
  ) {}

  state = () => this.#state;
  subscribe = (l: () => void) => {
    this.#listeners.add(l);
    return () => void this.#listeners.delete(l);
  };
  #tell(more: Partial<State> = {}) {
    const isOpen = (id: string) => !!this.#state.portal?.homes.some((h) => h.id === id);
    const circle = shown(this.#answer, this.#queue, isOpen);
    const signedIn = !!this.#word && !!circle.people[0];
    this.#state = { ...this.#state, ...more, circle, signedIn, waiting: this.#queue.length, saved: signedIn ? (circle.plans[0]?.saved ?? []) : this.#saved };
    this.#listeners.forEach((l) => l());
  }
  get #me() {
    return this.#answer.people[0]?.id ?? "";
  }

  /** Reads what the phone has kept, and then asks for news. */
  async open(locale: Locale): Promise<void> {
    this.#locale = locale;
    const { store, safe } = this.phone;
    const [word, me, saved, kept] = await Promise.all([safe.readWord(), store.read<KeptMe>("me"), store.read<string[]>("saved"), store.read<KeptPortal>(`portal-${locale}`)]);
    this.#saved = saved ?? [];
    if (word && me?.circle.people[0]) {
      this.#word = word;
      this.#answer = me.circle;
      this.#own = me.own;
      const waiting = await store.read<{ of: string; queue: Queue }>("queue");
      this.#queue = waiting?.of === this.#me ? waiting.queue : [];
    }
    this.gateway.as(this.#word);
    this.#tell({ ready: true, portal: kept?.of === this.#me ? kept.portal : undefined });
    await this.refresh();
  }
  async speak(locale: Locale): Promise<void> {
    if (locale === this.#locale) return;
    this.#locale = locale;
    const kept = await this.phone.store.read<KeptPortal>(`portal-${locale}`);
    // The homes in the other language are better than none, until the right ones have come.
    if (kept?.of === this.#me) this.#tell({ portal: kept.portal });
    await this.refresh();
  }

  /** Sends what waits and asks for news. Safe to call at any time. */
  async refresh(): Promise<void> {
    // A try that began before the signal came back says nothing about now.
    await this.#flushing;
    await this.#flush();
    const [locale, word] = [this.#locale, this.#word];
    try {
      const [me, portal] = await Promise.all([word ? this.gateway.me() : undefined, this.gateway.portal(locale, !!word)]);
      if (word !== this.#word) return;
      if (me) await this.#took(me);
      if (locale !== this.#locale) return;
      this.#tell({ portal, fresh: true, online: true });
      await this.phone.store.write(`portal-${locale}`, { of: this.#me, portal } satisfies KeptPortal);
      void this.#keepHomes();
    } catch (error) {
      if (word && word === this.#word && why(error) === "closed") {
        await this.#shut();
        return this.refresh();
      }
      this.#tell({ online: why(error) !== "later" });
    }
  }

  /* ---- What the client does ---- */

  /** Shown at once and sent when it can be. */
  do(doing: Doing, files: Attached[] = []): void {
    if (!this.#word) return;
    this.#queue = add(this.#queue, renamed(doing, this.#names), this.phone.now(), files, this.#sending);
    this.#tell();
    void this.#keepQueue();
    // Whoever has been shut out sees what anyone may see.
    void this.#flush().then(() => (this.#word ? undefined : this.refresh()));
  }
  toggleSaved(id: string): void {
    const now = this.#state.saved;
    const saved = now.includes(id) ? now.filter((x) => x !== id) : [...now, id].slice(-60);
    if (this.#state.signedIn) {
      const { id: _i, ...plan } = this.#state.circle.plans[0] ?? { id: "", saved: [], places: [] };
      this.do({ do: "plan", plan: { ...plan, saved } });
    } else {
      this.#saved = saved;
      this.#tell();
      void this.phone.store.write("saved", saved);
    }
    void this.#keepHomes();
  }
  seen(item: Item): void {
    this.#tell({ refused: this.#state.refused.filter((i) => i !== item) });
  }
  /** Where a file lies in the phone, if it does. */
  ownFile(file: string): Attached | string | undefined {
    const sent = this.#names.get(file);
    if (!isLocal(file) || sent) return this.#own[sent ?? file];
    return this.#queue.flatMap((i) => i.files).find((f) => f.name === file);
  }
  /** Whether the portal knows what the client last said about AI. No question goes out before it does. */
  async agreed(): Promise<boolean> {
    if (this.#queue.some((i) => i.doing.do === "ai")) await this.#flush();
    return !this.#queue.some((i) => i.doing.do === "ai");
  }
  /** An answer from the concierge has already been kept by the portal. */
  async answered(change: (circle: Circle) => Circle): Promise<void> {
    await this.#took(change(this.#answer));
  }

  #flush(): Promise<void> {
    if (!this.#word || !this.#queue.length) return this.#flushing ?? Promise.resolve();
    return (this.#flushing ??= this.#send().finally(() => (this.#flushing = undefined)));
  }
  async #send(): Promise<void> {
    const word = this.#word;
    const mine = () => word === this.#word;
    const done = await flush(
      {
        send: (command) => this.gateway.send(command),
        upload: async (file) => {
          const name = await this.gateway.upload(file);
          if (mine()) this.#own = { ...this.#own, [name]: file.uri };
          this.#names.set(file.name, name);
          return name;
        },
        checkIn: async (code) => {
          const { status } = await this.gateway.useKey(code);
          if (status === "wait") throw new AppError("wait");
          if (status !== "open") throw new AppError("input");
          return this.gateway.me();
        },
        why,
      },
      {
        queue: () => (mine() ? this.#queue : []),
        circle: () => this.#answer,
        save: (queue, sending) => {
          if (!mine()) return;
          this.#queue = queue;
          this.#sending = sending;
          void this.#keepQueue();
          this.#tell();
        },
        took: (circle) => void (mine() && void this.#took(circle)),
        refused: (item) => mine() && this.#tell({ refused: [...this.#state.refused, item] }),
      },
    );
    if (!mine()) return;
    if (done === "closed") return this.#shut();
    this.#tell({ online: done === "done" });
  }
  #writing: Promise<unknown> = Promise.resolve();
  /** One at a time, so that the last to be asked for is the last to be written. */
  #keep(name: string, value: () => unknown): Promise<void> {
    const next = this.#writing.then(() => this.phone.store.write(name, value())).catch(() => {});
    this.#writing = next;
    return next;
  }
  #keepQueue = () => this.#keep("queue", () => ({ of: this.#me, queue: this.#queue }));
  async #took(circle: Circle): Promise<void> {
    if (!circle.people[0]) return;
    this.#answer = circle;
    const used = new Set([...circle.diaries.flatMap((d) => d.pictures.map((p) => p.file)), ...circle.receipts.flatMap((r) => r.file?.file ?? []), ...circle.bookEvents.flatMap((e) => e.pictures.map((p) => p.file)), ...this.#queue.flatMap((i) => i.files.flatMap((f) => f.sent ?? []))]);
    for (const [name, uri] of Object.entries(this.#own)) if (!used.has(name)) this.phone.files.dropMine(uri);
    this.#own = Object.fromEntries(Object.entries(this.#own).filter(([name]) => used.has(name)));
    this.#tell();
    await this.#keep("me", () => ({ circle: this.#answer, own: this.#own }) satisfies KeptMe);
  }

  /* ---- Coming in and going out ---- */

  async useKey(code: string, guest?: Guest): Promise<{ status: Awaited<ReturnType<Gateway["useKey"]>>["status"]; staff?: boolean }> {
    const { status, staff, word } = await this.gateway.useKey(code, guest);
    if (status !== "open") return { status };
    if (word) await this.enter({ staff: false, word });
    else if (this.#word) await this.refresh();
    return { status, ...(staff ? { staff } : {}) };
  }
  async enter({ word }: LetIn): Promise<void> {
    if (!word) return;
    this.gateway.as(word);
    const me = await this.gateway.me();
    const id = me.people[0]?.id;
    const before = this.#me || (await this.phone.store.read<{ of: string }>("queue"))?.of;
    // What someone else left unsent in this phone is not for the one who comes in now.
    if (before && before !== id) await this.#clear();
    else if (!this.#queue.length) this.#queue = (await this.phone.store.read<{ queue: Queue }>("queue"))?.queue ?? [];
    await this.phone.safe.keepWord(word);
    this.gateway.as(word);
    this.#word = word;
    await this.#took(me);
    const saved = this.#saved;
    if (saved.length) {
      const { id: _i, ...plan } = me.plans[0] ?? { id: "", saved: [], places: [] };
      this.do({ do: "plan", plan: { ...plan, saved: [...new Set([...plan.saved, ...saved])].slice(0, 60) } });
      this.#saved = [];
      await this.phone.store.drop("saved");
    }
    this.#tell({ fresh: false });
    await this.refresh();
  }
  /** Signs out. Without signal the phone forgets just the same. */
  async leave(): Promise<void> {
    await this.gateway.leave().catch(() => {});
    await this.#clear();
    await this.refresh();
  }
  async removeAll(): Promise<void> {
    await this.gateway.removeAll();
    await this.#clear();
    await this.refresh();
  }
  /** The session has ended somewhere else. What was not sent stays, in case the same person comes back. */
  async #shut(): Promise<void> {
    this.#word = undefined;
    this.gateway.as(undefined);
    await this.phone.safe.dropWord();
    await Promise.all(["me", ...LOCALES.map((l) => `portal-${l}`)].map((n) => this.phone.store.drop(n)));
    if (!this.#queue.length) return this.#clear();
    this.#answer = nothing;
    this.#own = {};
    this.#queue = [];
    this.#tell({ portal: undefined, fresh: false });
  }
  async #clear(): Promise<void> {
    this.#word = undefined;
    this.gateway.as(undefined);
    await this.phone.safe.dropWord();
    this.#answer = nothing;
    this.#own = {};
    this.#queue = [];
    this.#sending = undefined;
    this.#names.clear();
    this.#keeping++;
    await this.#writing;
    await Promise.all(["me", "queue", ...LOCALES.map((l) => `portal-${l}`)].map((n) => this.phone.store.drop(n)));
    this.phone.files.dropEverything();
    this.#tell({ portal: undefined, fresh: false, refused: [] });
  }
  keepPhone = (phone: Phone) => (this.#word ? this.gateway.keepPhone(phone) : Promise.resolve());

  /** Saved homes, and those the client is about to visit or has visited, can be looked at in a stairwell without signal. */
  async #keepHomes(): Promise<void> {
    const round = ++this.#keeping;
    const { portal, saved, circle, fresh } = this.#state;
    if (!portal || !fresh) return;
    const wanted = new Set([...circle.visits.filter((v) => !v.cancelledAt).map((v) => v.listingId), ...saved, ...(circle.rooms[0]?.homes.map((h) => h.id) ?? [])]);
    const homes = portal.homes.filter((h) => wanted.has(h.id)).slice(0, MOST_KEPT);
    await this.phone.files.keepHomes(homes.flatMap((h) => picturesOf(h).map((p) => ({ key: keptKey(p.path), url: this.gateway.picture(p.path, widthFor(p.widths, KEPT_WIDTH)) }))), () => round !== this.#keeping);
  }
}

export const widthFor = (widths: number[], wanted: number) => widths.find((w) => w >= wanted) ?? widths.at(-1)!;
export const keptKey = (path: string) => `${path.replace(/[^\w-]/g, "_")}.webp`;
function picturesOf(h: Home) {
  const all = [h.hero, ...h.walk.flatMap((r) => r.pictures), ...h.surroundings, ...(h.plan ? [h.plan] : [])];
  const seen = new Set<string>();
  return [...all, ...all.flatMap((p) => p.altered?.original ?? [])].filter((p) => !seen.has(p.path) && !!seen.add(p.path));
}

/** The next viewing the client has signed up for and the portal still knows of. */
export function nextViewing(circle: Circle, portal: Portal | undefined, now: Date): { home: Home; visitId: string; viewingId?: string; start: string; end?: string } | undefined {
  return circle.visits
    .flatMap((v) => {
      const home = portal?.homes.find((h) => h.id === v.listingId);
      if (!home || v.cancelledAt || v.checkedInAt) return [];
      // Adam may have moved it since the client signed up.
      const viewing = upcomingViewings(home, now).find((x) => x.id === v.viewingId);
      return viewing ? [{ home, visitId: v.id, viewingId: viewing.id, start: viewing.start, ...(viewing.end ? { end: viewing.end } : {}) }] : [];
    })
    .sort((a, b) => a.start.localeCompare(b.start))[0];
}
