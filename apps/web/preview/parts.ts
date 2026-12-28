import { emptyLibrary, OWN, type Library, type Portal } from "@ljuset/domain";

/**
 * How the library is kept in the test link's data store. What comes from Mäklarringen is written when the link is
 * made; the page itself only writes Adam's parts and what visitors read. Everything under "studio" is his alone.
 */
export type Part = "source" | "pictures" | "english" | "own" | "edits" | "profile" | "versions";
export type Parts = Partial<Record<Part, unknown>>;
export const PARTS: Part[] = ["source", "pictures", "english", "own", "edits", "profile", "versions"];
export const RULES = [
  { path: "studio", read: "owner", write: "owner" },
  { path: "shown", read: "view", write: "owner" },
];

/** Whose a picture is, by how its name begins. The names from Mäklarringen begin with neither. */
const from = (id: string) => (id.startsWith("ADAM-") ? "own" : id.startsWith("V-") ? "versions" : "pictures");
const pick = <T,>(all: Record<string, T>, part: ReturnType<typeof from>) => Object.fromEntries(Object.entries(all).filter(([id]) => from(id) === part));

export const toParts = (l: Library): Record<Part, object> => ({
  source: { stores: l.stores.filter((s) => s.source !== OWN), runs: l.runs },
  pictures: { media: pick(l.media, "pictures"), documents: pick(l.documents, "pictures") },
  english: { english: l.english },
  own: { stores: l.stores.filter((s) => s.source === OWN), media: pick(l.media, "own"), documents: pick(l.documents, "own") },
  edits: { edits: l.edits },
  versions: { media: pick(l.media, "versions"), versions: l.versions, results: l.results, films: l.films },
  profile: l.profile ? { profile: l.profile } : {},
});

export function fromParts(parts: Parts): Library {
  const all = PARTS.map((p) => (parts[p] ?? {}) as Partial<Library>);
  const joined = <K extends "media" | "documents">(key: K): Library[K] => Object.assign({}, ...all.map((p) => p[key]));
  return { ...emptyLibrary(), ...Object.assign({}, ...all), stores: all.flatMap((p) => p.stores ?? []), media: joined("media"), documents: joined("documents") };
}

export type Shown = { portal: Portal };
