import { FACT_KEYS, FACTS, factSpec, withFacts, type FactKey, type FactValues } from "../listings/facts";
import type { Listing, ListingOverride, MediaItem } from "../listings/types";
import { freeSlug, OWN, prune, type Library, type ProfileEdit, type StoredDocument, type StoredPicture } from "./library";

/**
 * All the Studio can do. The server and the private test link run the same function, so a rule is written once.
 * Nothing here can delete: a home of Adam's own is put away, and an imported one is never written to.
 */
export type StudioCommand =
  | { do: "edit"; edit: ListingOverride }
  /** A new home, or the address and facts of one Adam entered before. */
  | { do: "own"; id: string; facts: FactValues; edit: ListingOverride }
  | { do: "profile"; profile: ProfileEdit }
  | { do: "picture"; id: string; picture: StoredPicture }
  | { do: "document"; id: string; document: StoredDocument };

export class InputError extends Error {
  override name = "InputError";
}

const slugOf = (text: string) =>
  text
    .toLocaleLowerCase("sv")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "bostad";

export function applyCommand(library: Library, command: StudioCommand, now: string): Library {
  switch (command.do) {
    case "picture":
      return { ...library, media: { ...library.media, [command.id]: command.picture } };
    case "document":
      return { ...library, documents: { ...library.documents, [command.id]: command.document } };
    case "profile":
      return { ...library, profile: command.profile };
    case "edit": {
      const known = library.stores.some((s) => s.listings.some((l) => l.listing.id === command.edit.id));
      if (!known) throw new InputError("edit.id");
      return putEdit(library, command.edit);
    }
    case "own": {
      const { id, facts } = command;
      const address = facts.address;
      if (typeof address !== "string" || command.edit.id !== id) throw new InputError("facts.address");
      const others = library.stores.flatMap((s) => s.listings).filter((s) => s.listing.id !== id);
      if (library.stores.some((s) => s.source !== OWN && s.listings.some((l) => l.listing.id === id))) throw new InputError("id");
      const store = library.stores.find((s) => s.source === OWN) ?? { source: OWN, syncedAt: now, listings: [] };
      const old = store.listings.find((s) => s.listing.id === id);
      const slug = old?.listing.slug ?? freeSlug(slugOf(address), new Set(others.map((s) => s.listing.slug)));
      const empty: Listing = { id, slug, sourceUrl: "", status: "coming", address, highlights: [], description: [], areaTexts: [], media: [], documents: [], viewings: [] };
      const stored = { listing: withFacts(empty, facts), firstSeen: old?.firstSeen ?? now, lastSeen: now };
      const next = { ...store, syncedAt: now, listings: [...store.listings.filter((s) => s !== old), stored] };
      return putEdit({ ...library, stores: [...library.stores.filter((s) => s.source !== OWN), next] }, command.edit);
    }
  }
}

const putEdit = (library: Library, edit: ListingOverride): Library => {
  const clean = prune(edit);
  if (clean.visibility === "open") {
    const own = library.stores.find((s) => s.source === OWN)?.listings.some((l) => l.listing.id === clean.id);
    if (own && !clean.sellerApprovedAt) throw new InputError("edit.sellerApprovedAt");
  }
  return { ...library, edits: [...library.edits.filter((e) => e.id !== clean.id), clean] };
};

/* ---- What comes in over the network is read field by field. Anything unknown stops the whole command. ---- */

type Reader<T> = (value: unknown, path: string) => T;
const fail = (path: string): never => {
  throw new InputError(path);
};
const text =
  (max: number): Reader<string> =>
  (v, p) =>
    typeof v === "string" && v.length <= max ? v : fail(p);
const number =
  (min: number, max: number): Reader<number> =>
  (v, p) =>
    typeof v === "number" && v >= min && v <= max ? v : fail(p);
const flag: Reader<boolean> = (v, p) => (typeof v === "boolean" ? v : fail(p));
const oneOf =
  <const T extends string>(...all: T[]): Reader<T> =>
  (v, p) =>
    all.includes(v as T) ? (v as T) : fail(p);
const list =
  <T>(of: Reader<T>, max = 200): Reader<T[]> =>
  (v, p) =>
    Array.isArray(v) && v.length <= max ? v.map((x, i) => of(x, `${p}.${i}`)) : fail(p);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const map =
  <T>(of: Reader<T>, max = 500): Reader<Record<string, T>> =>
  (v, p) =>
    isRecord(v) && Object.keys(v).length <= max ? Object.fromEntries(Object.entries(v).map(([k, x]) => [text(4000)(k, p), of(x, `${p}.${k}`)])) : fail(p);
type Shape = Record<string, Reader<unknown>>;
type Read<S extends Shape> = { [K in keyof S]?: ReturnType<S[K]> };
/** `need` names the fields that must be there. */
const object =
  <S extends Shape, N extends keyof S & string>(shape: S, need: N[]): Reader<Read<S> & { [K in N]: ReturnType<S[K]> }> =>
  (v, p) => {
    if (!isRecord(v)) return fail(p);
    for (const key of need) if (v[key] === undefined) fail(`${p}.${key}`);
    return Object.fromEntries(
      Object.entries(v).flatMap(([k, x]) => (x === undefined ? [] : [[k, (Object.hasOwn(shape, k) ? shape[k]! : fail(`${p}.${k}`))(x, `${p}.${k}`)]])),
    ) as Read<S> & { [K in N]: ReturnType<S[K]> };
  };

const id: Reader<string> = (v, p) => (typeof v === "string" && /^[\w-]{1,80}$/.test(v) ? v : fail(p));
const when: Reader<string> = (v, p) => (typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : fail(p));
const words = text(20_000);
const label = text(300);
const percent = number(0, 100);
const pair: Reader<[number, number]> = (v, p) => (Array.isArray(v) && v.length === 2 ? [percent(v[0], p), percent(v[1], p)] : fail(p));
const frame: Reader<[number, number, number, number]> = (v, p) => (Array.isArray(v) && v.length === 4 ? (v.map((x) => percent(x, p)) as [number, number, number, number]) : fail(p));
const bilingual = { sv: words, en: words };

const isFact = (key: string): key is FactKey => Object.hasOwn(FACTS, key);
const factValues =
  (own: boolean, empty = false): Reader<FactValues> =>
  (v, p) => {
    if (!isRecord(v)) return fail(p);
    return Object.fromEntries(
      Object.entries(v).map(([key, value]) => {
        const at = `${p}.${key}`;
        if (!isFact(key)) return fail(at);
        const { kind, options, ownOnly } = factSpec(key);
        if (ownOnly && !own) return fail(at);
        // A remembered source value may be empty: the source had nothing there.
        if (value === null && empty) return [key, value];
        if (kind === "money" || kind === "number" || kind === "year") return [key, number(0, 1e10)(value, at)];
        if (kind === "yesno") return [key, flag(value, at)];
        if (kind === "lines" || kind === "paragraphs") return [key, list(words)(value, at)];
        if (kind === "choice") return [key, options!.includes(value as string) || empty ? text(80)(value, at) : fail(at)];
        return [key, words(value, at)];
      }),
    ) as FactValues;
  };

const mediaItem: Reader<MediaItem> = object({ id, sourceUrl: text(0), order: number(0, 1e4), kind: oneOf("photo", "floorplan"), caption: label }, ["id", "sourceUrl", "order", "kind"]);
const readDocument = object(
  { id, name: label, kind: oneOf("description", "annual-report", "statutes", "economic-plan", "energy", "inspection", "other"), url: text(0), access: oneOf("public"), changedAt: when },
  ["id", "name", "kind", "url", "access"],
);
const readEdit = object(
  {
    id,
    hero: id,
    heroFocus: pair,
    rooms: list(object({ id: label, label, media: list(id), plan: list(frame, 20) }, ["id", "label", "media"]), 60),
    surroundings: list(id),
    alt: map(label),
    altered: map(object({ what: label, originalId: id }, ["what"])),
    mandatoryExtras: list(object({ label, monthly: number(0, 1e6) }, ["label", "monthly"]), 20),
    hidden: list(object({ field: ((v, p) => (typeof v === "string" && isFact(v) ? v : fail(p))) as Reader<FactKey>, also: list(label as Reader<keyof Listing>, 20), reason: object(bilingual, ["sv", "en"]), settled: flag }, ["field", "reason"]), 40),
    set: factValues(false),
    base: factValues(false, true),
    pictures: list(mediaItem),
    documents: list(readDocument, 40),
    viewings: list(object({ id, start: when, end: when, note: label, bookable: flag }, ["id", "bookable"]), 40),
    position: object({ lat: number(-90, 90), lng: number(-180, 180) }, ["lat", "lng"]),
    english: map(words),
    visibility: oneOf("open", "hidden", "draft"),
    afterSource: object({ as: oneOf("sold", "away"), since: when }, ["as", "since"]),
    questions: list(object({ id, ...bilingual, media: list(id, 20), field: oneOf(...FACT_KEYS), section: oneOf("pictures", "documents"), answered: flag, answer: text(4000) }, ["id", "sv", "en"]), 40),
    sellerApprovedAt: when,
    portalOnly: flag,
  },
  ["id"],
);
const readProfile = object(
  {
    set: object({ title: label, phone: label, about: list(words, 40) }, []),
    english: map(words),
    portrait: id,
    quotes: list(object({ id, text: words, english: words, author: label, consentAt: when }, ["id", "text", "author"]), 100),
  },
  ["set", "quotes"],
);

/** Turns a request body into a command, or throws an InputError that names the field. */
export function readCommand(body: unknown): StudioCommand {
  const input = isRecord(body) ? body : fail("body");
  switch (input.do) {
    case "edit":
      return { do: "edit", edit: readEdit(input.edit, "edit") };
    case "own":
      return { do: "own", id: id(input.id, "id"), facts: factValues(true)(input.facts, "facts"), edit: readEdit(input.edit, "edit") };
    case "profile":
      return { do: "profile", profile: readProfile(input.profile, "profile") };
    // A picture or a document comes as a file and gets its sizes from the server, never as a command from outside.
    default:
      return fail("do");
  }
}
