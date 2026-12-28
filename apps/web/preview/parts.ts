import { emptyLibrary, OWN, type Library, type Portal } from "@ljuset/domain";

/**
 * How the library is kept in the test link's data store. What comes from Mäklarringen is written when the link is
 * made; the page itself only writes Adam's parts and what visitors read. Everything under "studio" is his alone.
 */
export type Part = "source" | "pictures" | "english" | "own" | "edits" | "profile";
export type Parts = Partial<Record<Part, unknown>>;
export const PARTS: Part[] = ["source", "pictures", "english", "own", "edits", "profile"];
export const RULES = [
  { path: "studio", read: "owner", write: "owner" },
  { path: "shown", read: "view", write: "owner" },
];

const ADAM = "ADAM-";
const pick = <T,>(all: Record<string, T>, own: boolean) => Object.fromEntries(Object.entries(all).filter(([id]) => id.startsWith(ADAM) === own));

export const toParts = (l: Library): Record<Part, object> => ({
  source: { stores: l.stores.filter((s) => s.source !== OWN), runs: l.runs },
  pictures: { media: pick(l.media, false), documents: pick(l.documents, false) },
  english: { english: l.english },
  own: { stores: l.stores.filter((s) => s.source === OWN), media: pick(l.media, true), documents: pick(l.documents, true) },
  edits: { edits: l.edits },
  profile: l.profile ? { profile: l.profile } : {},
});

export function fromParts(parts: Parts): Library {
  const all = PARTS.map((p) => (parts[p] ?? {}) as Partial<Library>);
  const joined = <K extends "media" | "documents">(key: K): Library[K] => Object.assign({}, ...all.map((p) => p[key]));
  return { ...emptyLibrary(), ...Object.assign({}, ...all), stores: all.flatMap((p) => p.stores ?? []), media: joined("media"), documents: joined("documents") };
}

export type Shown = { portal: Portal };
