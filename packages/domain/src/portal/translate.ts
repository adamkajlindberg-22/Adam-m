import type { Library } from "../library/library";
import { alteredWords } from "./build";
import type { PictureLabel } from "../pictures/recipe";
import { englishOfClips } from "../pictures/film";
import type { Portal } from "./model";

/** Names, addresses and codes read the same in every language. What is said in a film has its own English. */
const KEEP = new Set(["id", "slug", "address", "name", "status", "kind", "path", "blur", "hash", "url", "sourceUrl", "website", "bookingUrl", "email", "phone", "orgNumber", "energyClass", "apartmentNumber", "access", "author", "type", "light", "opening", "move"]);

/**
 * Swaps each Swedish text for its translation. The Swedish text itself is the key, so when the source
 * changes a text the old translation stops matching and the page shows the Swedish one instead of a wrong one.
 */
export function translatePortal(portal: Portal, words: Record<string, string>): Portal {
  const swap = (value: unknown): unknown => {
    if (typeof value === "string") return words[value] ?? value;
    if (Array.isArray(value)) return value.map(swap);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === "cues" || (KEEP.has(k) && typeof v === "string") ? v : swap(v)]));
    return value;
  };
  return swap(portal) as Portal;
}

/** Sentences on the pages that have no translation yet. */
export function untranslated(portal: Portal, words: Record<string, string>): string[] {
  const found = new Set<string>();
  const look = (value: unknown, key = ""): void => {
    if (typeof value === "string") {
      if (!KEEP.has(key) && /\p{L}{2,}\s\p{L}/u.test(value) && !(value in words)) found.add(value);
    } else if (Array.isArray(value)) value.forEach((v) => look(v, key));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) look(v, k);
  };
  look(portal);
  return [...found];
}

/** Every English text there is: ours, the ones made for the source's texts, and Adam's own, which win. */
export function englishOf(library: Library, ours: Record<string, string>): Record<string, string> {
  const words: Record<string, string> = {
    ...ours,
    ...library.english,
    ...Object.assign({}, ...library.edits.map((e) => e.english)),
    ...library.profile?.english,
    ...Object.fromEntries((library.profile?.quotes ?? []).flatMap((q) => (q.english ? [[q.text, q.english]] : []))),
  };
  // Labels are made in both languages at once, also where Adam has added something of his own.
  const said = (label: PictureLabel | undefined, own?: string) => label && (words[alteredWords(label.sv, own)] = alteredWords(label.en, own && (words[own] ?? own)));
  for (const picture of Object.values(library.media)) said(picture.declared);
  for (const edit of library.edits)
    for (const id of new Set([...Object.keys(edit.versions ?? {}), ...Object.keys(edit.altered ?? {})]))
      for (const label of [library.versions[edit.versions?.[id] ?? ""]?.label, library.media[id]?.declared]) said(label, edit.altered?.[id]?.what);
  for (const [sv, en] of Object.values(library.films).flatMap(englishOfClips)) words[sv] = en;
  return words;
}
