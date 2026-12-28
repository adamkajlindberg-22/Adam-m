import { addTurn, applyClient, askedViews, applyLead, applyStaff, buildPortal, clearDue, emptyCircle, englishOf, forStudio, hashCode, heldHomes, isCode, isStaff, likenessOf, lookIn, movedViewings, newCode, newId, NO_NOTICES, noticesOf, onlyFor, openHomes, openKey, portalFor, saleNumbers, shortPortal, tell, translatePortal, tryKey, type Circle, type AssociationReport, type Library, type Person, type Portal } from "@ljuset/domain";
import { ENTRANCE, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import type { Locale } from "@ljuset/i18n";
import { ClientError, type AiState, type ClientGateway, type Dictate } from "@/client/gateway";
import type { Sample } from "./concierge";
import type { KeyPage } from "@/client/KeyView";
import { routesFor } from "@/lib/routes";
import { StudioError, type StudioGateway } from "@/studio/gateway";
import { hashOf } from "./hash";
import { shrink, storeGateway, use, type Assets, type Db } from "./store";

/** Whoever looks is always Adam. This is whose eyes he borrows: his own, a visitor's or one person's. */
export const ADAM = "adam";
export const VISITOR = "";
const LINK_MINUTES = 15;
const PIECE = 200_000;
const VIEW = "ljuset.view.v1";
declare const LINK_ADDRESS: string;

const now = () => new Date().toISOString();
/** The store refuses what JSON leaves out. */
const plain = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

export interface Seen {
  view: string;
  circle: Circle;
  /** Everything there is, in both languages, before anyone's rights are asked about. */
  all?: Record<Locale, Portal>;
  open: Set<string>;
  /** How many voice messages have been fetched, so that a player finds its sound. */
  sounds: number;
}

/** Where Claude cannot be asked, that can take a minute to become clear. Nobody waits that long. */
const soon = <T,>(what: Promise<T | null>) => Promise.race([what.then((x) => x ?? undefined), new Promise<undefined>((done) => setTimeout(() => done(undefined), 4000))]);

type Reads = Record<string, { report?: AssociationReport }>;
interface Dictation {
  start(): Promise<unknown>;
  stop(): Promise<unknown>;
  onPartial(heard: (o: { text: string }) => void): (() => void) | void;
  onFinal(heard: (o: { text: string }) => void): (() => void) | void;
  onState(changed: (o: { state: string; reason?: string }) => void): (() => void) | void;
}
/** Speech to text by the link viewer. It listens to one question at a time, and is asked straight from the click. */
function dictateWith(d: Dictation): Dictate {
  let now: Parameters<Dictate>[0] | undefined;
  let said = "";
  const end = (failed: boolean) => {
    now?.ended(failed);
    now = undefined;
  };
  d.onPartial(({ text }) => now?.heard(`${said} ${text}`.trim(), false));
  d.onFinal(({ text }) => {
    said = `${said} ${text}`.trim();
    now?.heard(said, true);
  });
  d.onState(({ state }) => state === "idle" && end(false));
  return (o) => {
    now = o;
    said = "";
    d.start().catch(() => end(true));
    return () => void d.stop().catch(() => end(true));
  };
}

/**
 * Everything about people in the private test link. The rules are the same as on the server, but here one owner plays
 * every part, and nobody else can read or write a single row of it. That is why real clients have no place in it.
 */
export class LinkPeople {
  #seen: Seen;
  #listeners = new Set<() => void>();
  #sounds = new Map<string, string>();
  /** The documents whose words are in the store, with what the annual reports say in figures. */
  #library: Library | undefined;
  #reads: Reads = {};
  #sample = use<Sample>("sample");
  #refused = false;
  constructor(readonly db: Db) {
    this.#seen = { view: ADAM, circle: emptyCircle(), open: new Set(), sounds: 0 };
    try {
      this.#seen.view = sessionStorage.getItem(VIEW) ?? ADAM;
    } catch {
      // Without a memory of its own, the page opens as Adam.
    }
  }
  subscribe = (l: () => void) => {
    this.#listeners.add(l);
    return () => void this.#listeners.delete(l);
  };
  seen = () => this.#seen;
  #tell() {
    this.#seen = { ...this.#seen };
    this.#listeners.forEach((l) => l());
  }

  async load() {
    void use<Dictation>("dictation").then((d) => d && (this.client.dictate = dictateWith(d)));
    const [library, reads] = await Promise.all([storeGateway(this.db).load(), this.db.doc("studio/reads").get().catch(() => undefined)]);
    this.#reads = (reads?.data()?.reads as Reads | undefined) ?? {};
    this.takeIn(library);
    await this.people();
  }
  takeIn(library: Library) {
    this.#library = library;
    const open = buildPortal(library, ENTRANCE);
    const homes = [...open.homes, ...buildPortal(library, ENTRANCE, heldHomes(library)).homes];
    const read = <D extends { id: string }>(d: D) => (this.#reads[d.id] ? { ...d, read: true, ...this.#reads[d.id] } : d);
    const sv = { ...open, homes: homes.map((h) => ({ ...h, documents: h.documents.map(read) })) };
    this.#seen = { ...this.#seen, open: new Set(open.homes.map((h) => h.id)), all: { sv, en: translatePortal(sv, englishOf(library, OVERRIDES_IN_ENGLISH)) } };
    this.#tell();
  }
  async #read(): Promise<Circle> {
    const snap = await this.db.doc("studio/clients").get();
    const kept = snap.data()?.circle as Circle | undefined;
    const adam: Person = { id: ADAM, name: "Adam Lindberg", language: "sv", state: "active", roles: ["owner"], homes: [], notices: NO_NOTICES, createdAt: now() };
    if (!kept && window.TRY_AT) return this.#made();
    // Someone kept before a kind of notice existed gets what a new client begins with.
    return kept ? { ...emptyCircle(), ...kept, people: kept.people.map((p) => ({ ...p, notices: noticesOf(p) })) } : { ...emptyCircle(), people: [adam] };
  }
  /** Where each browser remembers for itself, the page begins with a made-up client who has something in every room. */
  async #made(): Promise<Circle> {
    const [{ demoCircle }, { TRY_CODES }] = await Promise.all([import("@ljuset/domain/demo"), import("@ljuset/domain/demo/codes")]);
    const circle = plain(await demoCircle(this.#seen.all!.sv.homes, TRY_CODES));
    await this.db.doc("studio/clients").set({ circle });
    return circle;
  }
  /** Reads what is there, works on it and writes it back. */
  async change(work: (circle: Circle) => Circle): Promise<Circle> {
    const before = await this.#read();
    const after = work(clearDue(before, now()));
    if (after !== before) await this.db.doc("studio/clients").set(plain({ circle: { ...after, messages: after.messages.slice(-200) } }));
    this.#seen = { ...this.#seen, circle: after };
    this.#tell();
    void this.#fetchSounds(after);
    return after;
  }
  people = () => this.change((c) => c);

  look(view: string, quietly = false) {
    this.#seen = { ...this.#seen, view };
    try {
      sessionStorage.setItem(VIEW, view);
    } catch {
      // It lasts as long as the page does.
    }
    if (!quietly) this.#tell();
  }
  /** What the one whose eyes are borrowed has of their own. A seller's pictures come with the question, as they do from the server. */
  own(circle = this.#seen.circle): Circle {
    const homes = this.#seen.all?.sv.homes ?? [];
    const mine = onlyFor(circle, this.#seen.view, now(), (id) => {
      const home = homes.find((h) => h.id === id);
      return home && saleNumbers(circle, id, likenessOf({ ...home, roomCount: home.roomCount }));
    });
    return { ...mine, pictureRequests: mine.pictureRequests.map((r) => ({ ...r, views: this.#library ? askedViews(this.#library, r) : [] })) };
  }
  /** The pages as the one whose eyes are borrowed would see them. */
  portal(locale: Locale): Portal | undefined {
    const { all, open, view, circle } = this.#seen;
    if (!all) return undefined;
    const homes = all[locale];
    return view === VISITOR ? shortPortal({ ...homes, homes: homes.homes.filter((h) => open.has(h.id)) }) : portalFor(circle, circle.people.find((p) => p.id === view), homes, open, now());
  }
  who(): "none" | "client" | "staff" {
    const { view, circle } = this.#seen;
    if (view === VISITOR) return "none";
    const person = circle.people.find((p) => p.id === view);
    return view === ADAM || isStaff(person) ? "staff" : person ? "client" : "none";
  }

  /* ---- Voice messages: too large for one row, so they lie in several ---- */

  async keepSound(sound: Blob): Promise<string> {
    const text = await new Promise<string>((done, fail) => {
      const reader = Object.assign(new FileReader(), { onload: () => done(String(reader.result)), onerror: () => fail(new StudioError("file")) });
      reader.readAsDataURL(sound);
    });
    const id = newId();
    const pieces = Math.ceil(text.length / PIECE);
    if (pieces > 12) throw new StudioError("large");
    for (let i = 0; i < pieces; i++) await this.db.doc(`studio/voice-${id}-${i}`).set({ of: pieces, piece: text.slice(i * PIECE, (i + 1) * PIECE) });
    this.#sounds.set(id, URL.createObjectURL(sound));
    return id;
  }
  async #fetchSounds(circle: Circle) {
    const all = [...circle.rooms.flatMap((r) => r.homes.map((h) => h.voice)), ...circle.intakes.map((i) => i.voice)];
    const wanted = all.flatMap((v) => (v && !this.#sounds.has(v.file) ? [v.file] : []));
    for (const id of wanted) {
      this.#sounds.set(id, "");
      const read = async (i: number) => (await this.db.doc(`studio/voice-${id}-${i}`).get()).data() as { of: number; piece: string } | undefined;
      const first = await read(0).catch(() => undefined);
      if (!first) continue;
      const rest = await Promise.all(Array.from({ length: first.of - 1 }, (_, i) => read(i + 1)));
      const text = first.piece + rest.map((r) => r?.piece ?? "").join("");
      const [head = "", body = ""] = text.split(",");
      const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
      this.#sounds.set(id, URL.createObjectURL(new Blob([bytes], { type: /^data:([\w/]+)/.exec(head)?.[1] ?? "audio/webm" })));
      this.#seen = { ...this.#seen, sounds: this.#seen.sounds + 1 };
      this.#tell();
    }
  }

  async #keepPicture(file: File) {
    const assets = await use<Assets>("assets");
    if (!assets) throw new ClientError("network");
    const { blob, width, height } = await shrink(file, false).catch(() => Promise.reject(new ClientError("file")));
    const kept = await assets.upload(blob).catch(() => Promise.reject(new ClientError("network")));
    return { file: kept.id, width, height };
  }
  async #download(filename: string, data: string) {
    const downloads = await use<{ save(file: { filename: string; data: string }): Promise<unknown> }>("downloads");
    if (!downloads) throw new ClientError("network");
    await downloads.save({ filename, data });
  }

  /** What stands behind a key, without using it up. */
  async peek(code: string, locale: Locale): Promise<KeyPage> {
    const { all, view } = this.#seen;
    const hash = isCode(code) ? await hashCode(code) : "";
    const circle = await this.people();
    const key = circle.keys.find((k) => k.hash === hash);
    const signedIn = this.who() === "client" ? view : undefined;
    const door = tryKey(circle, key, now(), signedIn);
    const homes = all?.[locale].homes ?? [];
    const home = homes.find((h) => h.id === key?.listingId);
    const seen = home ?? homes[0];
    return {
      code,
      door,
      kind: key?.kind,
      ...(door === "open" ? { name: circle.people.find((p) => p.id === (key?.personId ?? signedIn))?.name, greeting: key?.greeting } : {}),
      ...(door === "open" && key?.opens ? { opens: key.opens } : {}),
      ...(seen ? { behind: { picture: seen.hero, focus: seen.heroFocus } } : {}),
      ...(home ? { home: { slug: home.slug, address: home.address } } : {}),
    };
  }

  client: ClientGateway = {
    who: () => this.who(),
    subscribe: this.subscribe,
    me: async () => this.own(),
    send: async (command) => {
      const { view, open } = this.#seen;
      const circle = await this.change((c) => applyClient(c, view, command, (id) => open.has(id), now())).catch(() => Promise.reject(new ClientError("network")));
      return this.own(circle);
    },
    addPicture: (file) => this.#keepPicture(file),
    addReceipt: async (file) => {
      if (file.type !== "application/pdf") {
        const { file: id, ...size } = await this.#keepPicture(file);
        return { file: id, type: "image/webp", ...size };
      }
      const assets = await use<Assets>("assets");
      if (!assets) throw new ClientError("network");
      return { file: (await assets.upload(file).catch(() => Promise.reject(new ClientError("network")))).id, type: "application/pdf" };
    },
    tipUrl: (code, locale) => `${LINK_ADDRESS}${hashOf(`${routesFor(locale).start === "/" ? "" : routesFor(locale).start}/tips-${code}`)}`,
    save: (name, text) => this.#download(name, text),
    file: (id) => this.#sounds.get(id) ?? `/_blob/${id}`,
    sendForm: async (lead) => {
      // Here anyone may be writing, and nobody would ever read it. So nothing is kept, and the page says that.
      if (window.TRY_AT) return "not-sent";
      await this.change((c) => applyLead(c, lead, now()));
      return "delivered";
    },
    askForLink: async (email) => {
      const code = newCode();
      const hash = await hashCode(code);
      await this.change((c) => {
        const found = c.people.filter((p) => p.state === "active" && p.email === email.toLowerCase());
        const person = found.find((p) => p.roles.some((r) => r !== "viewing")) ?? found[0];
        if (!person) return c;
        const at = now();
        const key = { id: newId(), kind: "signin" as const, hash, personId: person.id, createdAt: at, expiresAt: new Date(Date.now() + LINK_MINUTES * 60_000).toISOString() };
        return tell({ ...c, keys: [...c.keys, key] }, person.id, "signin", at, { text: code });
      });
      return "sent";
    },
    useKey: async (code, guest) => {
      const hash = isCode(code) ? await hashCode(code) : "";
      const signedIn = this.who() === "client" ? this.#seen.view : undefined;
      let result: Awaited<ReturnType<ClientGateway["useKey"]>> = { status: "unknown" };
      await this.change((c) => {
        const at = now();
        const key = c.keys.find((k) => k.hash === hash);
        const door = tryKey(c, key, at, signedIn);
        if (!key || (door !== "open" && !(door === "ask-name" && guest))) {
          result = { status: door };
          return c;
        }
        const opened = openKey(c, key, at, signedIn, guest);
        const people = opened.circle.people.map((p) => (p.id === opened.personId ? { ...p, seenAt: at } : p));
        result = { status: "open", staff: isStaff(people.find((p) => p.id === opened.personId)) };
        // The door is still swinging, so the page is told when it has opened.
        this.look(opened.personId, true);
        return { ...opened.circle, people };
      });
      return result;
    },
    exportAll: async () => {
      await this.#download("ljuset-hemma.json", JSON.stringify(this.own(), null, 2));
    },
    leave: async () => this.look(VISITOR, true),
    removeAll: async () => {
      const { view } = this.#seen;
      await this.change((c) => clearDue({ ...c, people: c.people.map((p) => (p.id === view ? { ...p, state: "leaving", leavingAt: new Date(0).toISOString() } : p)) }, now()));
      this.look(VISITOR, true);
    },
    go: (href) => {
      this.#tell();
      location.hash = hashOf(href);
    },
    askState: async () => this.#askState(await soon(this.#sample)),
    ask: async (asked, tell, signal) => {
      const { view, circle } = this.#seen;
      const sample = await soon(this.#sample);
      const { answer } = await import("./concierge");
      const turn = await answer({
        db: this.db,
        portal: this.portal(asked.locale)!,
        talk: circle.talks.find((t) => t.id === asked.talkId && t.personId === view),
        asked,
        sample: this.#askState(sample) === "on" ? sample : undefined,
        onRefused: () => void (this.#refused = true),
        tell,
        signal,
      });
      await this.change((c) => addTurn(c, view, asked.talkId, plain(turn)));
      return { turn, state: this.#askState(sample) };
    },
  };
  #askState(sample: Sample | undefined): AiState {
    const { view, circle } = this.#seen;
    return !sample || this.#refused ? "off" : circle.people.find((p) => p.id === view)?.aiAt ? "on" : "no-consent";
  }

  studio(): StudioGateway {
    const homes = storeGateway(this.db);
    const { view, circle } = this.#seen;
    const me = isStaff(circle.people.find((p) => p.id === view)) ? view : ADAM;
    /** An assistant never sees a link that signs someone in. */
    const fit = (c: Circle) => {
      const seen = forStudio(c);
      return me === ADAM ? seen : { ...seen, messages: seen.messages.filter((m) => m.kind !== "signin") };
    };
    const lost = () => Promise.reject(new StudioError("network"));
    return {
      ...homes,
      me,
      load: async () => {
        const library = await homes.load();
        this.takeIn(library);
        return library;
      },
      send: async (command) => {
        const before = await homes.load();
        const after = await homes.send(command);
        this.takeIn(after);
        const at = now();
        await this.change((c) => movedViewings(openHomes(before), openHomes(after), c, at).reduce((all, m) => tell(all, m.personId, "viewing", at, { listingId: m.listingId }), c));
        return after;
      },
      people: async () => fit(await this.people().catch(lost)),
      act: async (command) => fit(await this.change((c) => applyStaff(c, command, me, now(), lookIn((this.#seen.all?.sv.homes ?? []).filter((h) => this.#seen.open.has(h.id))))).catch(lost)),
      voice: (_client, sound) => this.keepSound(sound),
      intakePicture: (_client, file) => this.#keepPicture(file).catch((e: ClientError) => Promise.reject(new StudioError(e.code === "file" ? "file" : "network"))),
      file: (id) => this.client.file(id),
      keyUrl: (code, locale) => `${LINK_ADDRESS}${hashOf(routesFor(locale).open(code))}`,
      homeUrl: (slug, locale) => `${LINK_ADDRESS}${hashOf(routesFor(locale).home(slug))}`,
      canWrite: async () => !!(await soon(this.#sample)) && !this.#refused,
      write: async (asked) => {
        const sample = await soon(this.#sample);
        return sample ? (await import("./concierge")).draftText(sample, asked, () => (this.#refused = true)) : { why: "off" };
      },
      tryKey: (code, locale) => {
        this.look(VISITOR);
        this.client.go(routesFor(locale).open(code));
      },
    };
  }
}
