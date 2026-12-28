import { FACT_KEYS, factOf, factsOf, factSpec, isWords, readFact, type FactKey, type FactValue, type FactValues } from "../listings/facts";
import type { Listing, ListingOverride, RoomScene } from "../listings/types";
import type { StudioCommand } from "./commands";
import { editFact, type Library } from "./library";

/** What has been typed about a home and not saved. Only the fields that were touched have a text. */
export interface Draft {
  edit: ListingOverride;
  text: Partial<Record<FactKey, string>>;
  english: Partial<Record<FactKey, string>>;
}

export type DraftError = { kind: "unreadable" } | { kind: "missing" } | { kind: "english"; count: number };
export type DraftErrors = Partial<Record<FactKey | "sellerApprovedAt", DraftError>>;

const partsOf = (value: FactValue | undefined): string[] => (Array.isArray(value) ? value : typeof value === "string" ? [value] : []);

/** The English of Adam's own words, for the form. Empty when a part has none yet. */
export function englishText(library: Library, edit: ListingOverride, key: FactKey, value: FactValue | undefined): string {
  const parts = partsOf(value).map((p) => edit.english?.[p] ?? library.english[p] ?? "");
  return parts.some(Boolean) ? parts.join(factSpec(key).kind === "lines" ? "\n" : "\n\n") : "";
}

/**
 * Turns what was typed into one command, or tells which fields stand in the way.
 * On an imported home only what differs from the source is kept, so later news from the source still comes through.
 */
export function readDraft(library: Library, id: string, listing: Listing | undefined, own: boolean, draft: Draft): { command?: StudioCommand; errors: DraftErrors } {
  const errors: DraftErrors = {};
  const facts: FactValues = own && listing ? factsOf(listing) : {};
  let edit: ListingOverride = { ...draft.edit, id };
  const english = { ...edit.english };

  for (const key of FACT_KEYS) {
    const typed = draft.text[key];
    let value = own ? facts[key] : edit.set?.[key];
    // What the form showed before anything was typed.
    const shown = value ?? (own ? undefined : factOf(listing!, key));
    if (typed !== undefined) {
      try {
        value = readFact(key, typed);
      } catch {
        errors[key] = { kind: "unreadable" };
        continue;
      }
      if (own) {
        if (value === undefined) delete facts[key];
        else facts[key] = value;
      } else {
        edit = editFact(listing!, edit, key, value);
        value = edit.set?.[key];
      }
    }
    if (!isWords(key) || (typed === undefined && draft.english[key] === undefined)) continue;
    const parts = partsOf(value);
    for (const p of partsOf(shown)) if (!parts.includes(p)) delete english[p];
    if (!parts.length) continue;
    // The English stays under the Swedish in the form, so what stands there is what is saved.
    const translated = partsOf(readFact(key, draft.english[key] ?? englishText(library, draft.edit, key, shown)));
    if (!translated.length) for (const p of parts) delete english[p];
    else if (translated.length !== parts.length) errors[key] = { kind: "english", count: parts.length };
    else parts.forEach((p, i) => (english[p] = translated[i]!));
  }
  edit = { ...edit, english };
  if (own && !facts.address) errors.address = { kind: "missing" };
  if (own && edit.visibility === "open" && !edit.sellerApprovedAt) errors.sellerApprovedAt = { kind: "missing" };
  if (Object.keys(errors).length) return { errors };
  return { errors, command: own ? { do: "own", id, facts, edit } : { do: "edit", edit } };
}

export const AROUND = "omgivningen";

/** Moves a picture to a room, to the surroundings or out of both. A room without pictures goes away. */
export function placePicture(edit: ListingOverride, id: string, to: string | { label: string } | undefined): ListingOverride {
  const without = (ids: string[]) => ids.filter((x) => x !== id);
  let rooms: RoomScene[] = (edit.rooms ?? []).map((r) => (r.id === to ? { ...r, media: r.media.includes(id) ? r.media : [...r.media, id] } : { ...r, media: without(r.media) }));
  const label = typeof to === "object" ? to.label.trim() : "";
  if (label) {
    const known = rooms.find((r) => r.label.toLocaleLowerCase("sv") === label.toLocaleLowerCase("sv"));
    if (known) rooms = rooms.map((r) => (r === known ? { ...r, media: [...without(r.media), id] } : r));
    else {
      const base = label.toLocaleLowerCase("sv").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "rum";
      let roomId = base;
      for (let n = 2; rooms.some((r) => r.id === roomId) || roomId === AROUND; n++) roomId = `${base}-${n}`;
      rooms.push({ id: roomId, label, media: [id] });
    }
  }
  const surroundings = without(edit.surroundings ?? []);
  if (to === AROUND) surroundings.push(id);
  rooms = rooms.filter((r) => r.media.length);
  const { rooms: _r, surroundings: _s, ...rest } = edit;
  return { ...rest, ...(rooms.length ? { rooms } : {}), ...(surroundings.length ? { surroundings } : {}) };
}

export const roomOf = (edit: ListingOverride, id: string): string | undefined => edit.rooms?.find((r) => r.media.includes(id))?.id ?? (edit.surroundings?.includes(id) ? AROUND : undefined);
