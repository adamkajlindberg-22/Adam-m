"use client";
import { applyCommand, buildPortal, englishOf, OWN, readDraft, records, translatePortal, type Draft, type Library, type Portal } from "@ljuset/domain";
import { ENTRANCE, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import type { Locale } from "@ljuset/i18n";

/** The portal with one home in it, as a visitor would see it, with what Adam has typed but not saved. */
export function previewed(library: Library, id: string, draft: Draft | undefined, locale: Locale): Portal {
  const stored = records(library).find((r) => r.stored.listing.id === id);
  let shown = library;
  if (stored && draft) {
    // Whether it may be shown to others does not matter here.
    const { command } = readDraft(library, id, stored.stored.listing, stored.source === OWN, { ...draft, edit: { ...draft.edit, visibility: "draft" } });
    if (command) shown = applyCommand(library, command, new Date().toISOString());
  }
  const record = records(shown).find((r) => r.stored.listing.id === id);
  const swedish = buildPortal(shown, ENTRANCE, record ? [record.home] : []);
  return locale === "sv" ? swedish : translatePortal(swedish, englishOf(shown, OVERRIDES_IN_ENGLISH));
}
