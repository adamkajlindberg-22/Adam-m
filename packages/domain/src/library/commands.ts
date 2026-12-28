import { FACT_KEYS, FACTS, factSpec, withFacts, type FactKey, type FactValues } from "../listings/facts";
import { TOPICS, type KnowledgeLayer } from "../knowledge/types";
import type { Listing, ListingOverride, MediaItem } from "../listings/types";
import type { FilmFile } from "../pictures/film";
import { readDirection } from "../pictures/read";
import { needsLabel, type ModelResult, type PictureVersion } from "../pictures/recipe";
import { fail, flag, id, InputError, isRecord, list, map, number, object, oneOf, text, when, type Reader } from "./read";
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
  | { do: "document"; id: string; document: StoredDocument }
  /** A picture that has been worked on, a picture from a model and a film. All three come from the darkroom, never from outside. */
  | { do: "version"; version: PictureVersion; picture: StoredPicture }
  | { do: "result"; result: ModelResult }
  | { do: "film"; film: FilmFile }
  /** Adam's own answers, rates and words about the areas. */
  | { do: "guide"; guide: KnowledgeLayer };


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
    case "version": {
      const { version, picture } = command;
      // The label is worked out from the recipe before this. A version that needs one and has none has come some other way.
      if (library.versions[version.id] || library.versions[version.of] || !library.media[version.of]) throw new InputError("version");
      if (needsLabel(version.recipe) && !version.label) throw new InputError("version.label");
      return { ...library, versions: { ...library.versions, [version.id]: version }, media: { ...library.media, [version.id]: picture } };
    }
    case "result":
      return { ...library, results: { ...library.results, [command.result.id]: command.result } };
    case "film":
      return { ...library, films: { ...library.films, [command.film.id]: command.film } };
    case "profile":
      return { ...library, profile: command.profile };
    case "guide":
      return { ...library, guide: command.guide };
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
  for (const [of, used] of Object.entries(clean.versions ?? {})) if (library.versions[used]?.of !== of || library.versions[used]?.test) throw new InputError("edit.versions");
  for (const [of, waits] of Object.entries(clean.waiting ?? {})) if (library.versions[waits]?.of !== of || library.versions[waits]?.test) throw new InputError("edit.waiting");
  for (const [format, film] of Object.entries(clean.films ?? {})) if (library.films[film]?.listingId !== clean.id || library.films[film]?.format !== format) throw new InputError("edit.films");
  if (clean.visibility === "open") {
    const own = library.stores.find((s) => s.source === OWN)?.listings.some((l) => l.listing.id === clean.id);
    if (own && !clean.sellerApprovedAt) throw new InputError("edit.sellerApprovedAt");
  }
  return { ...library, edits: [...library.edits.filter((e) => e.id !== clean.id), clean] };
};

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
  { id, name: label, kind: oneOf("description", "annual-report", "statutes", "economic-plan", "energy", "inspection", "other"), url: text(0), access: oneOf("public", "viewing-guest", "member", "buyer"), changedAt: when },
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
    versions: map(id),
    waiting: map(id),
    seenAnswer: id,
    seenText: id,
    direction: readDirection,
    films: object({ tall: id, wide: id }, []),
    vouched: map(object({ how: label, at: when }, ["how", "at"])),
    mandatoryExtras: list(object({ label, monthly: number(0, 1e6) }, ["label", "monthly"]), 20),
    hidden: list(object({ field: ((v, p) => (typeof v === "string" && isFact(v) ? v : fail(p))) as Reader<FactKey>, also: list(label as Reader<keyof Listing>, 20), reason: object(bilingual, ["sv", "en"]), settled: flag }, ["field", "reason"]), 40),
    set: factValues(false),
    base: factValues(false, true),
    pictures: list(mediaItem),
    documents: list(readDocument, 40),
    access: map(oneOf("public", "viewing-guest", "member", "buyer"), 100),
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

const both = object({ sv: words, en: words }, ["sv", "en"]);
const asked = object({ sv: list(label, 20), en: list(label, 20) }, ["sv", "en"]);
const link: Reader<string> = (v, p) => (typeof v === "string" && v.length <= 1000 && /^https:\/\/[^\s]+$/.test(v) ? v : fail(p));
const readSource = object({ publisher: label, title: label, url: link, published: when, checkedAt: when }, ["publisher", "title", "url", "checkedAt"]);
const readGuide: Reader<KnowledgeLayer> = object(
  {
    entries: list(object({ id, topic: oneOf(...TOPICS), title: both, answer: both, detail: both, questions: asked, source: readSource, more: list(readSource, 5), validFrom: when, checkEveryDays: number(1, 3650) }, ["id", "topic", "title", "answer", "detail", "questions", "checkEveryDays"]), 200),
    hidden: list(id, 400),
    rates: list(object({ key: id, value: number(-1e9, 1e10), unit: label, validFrom: when, validTo: when, source: readSource }, ["key", "value", "unit", "source"]), 200),
    areas: map(both, 20),
  },
  ["entries", "hidden", "rates", "areas"],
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
    case "guide":
      return { do: "guide", guide: readGuide(input.guide, "guide") };
    // A picture or a document comes as a file and gets its sizes from the server, never as a command from outside.
    default:
      return fail("do");
  }
}
