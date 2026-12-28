"use client";
import { applyCommand, buildPortal, englishOf, OWN, readDraft, records, translatePortal } from "@ljuset/domain";
import { ENTRANCE, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import { HomeView } from "@/views/HomeView";
import { useStudio, useStudioWords } from "./context";
import css from "./Studio.module.css";

/** The page exactly as a visitor would see it, with what Adam has typed but not saved. */
export default function Preview({ id }: { id: string }) {
  const { library, drafts, href } = useStudio();
  const { t, locale } = useStudioWords();
  const stored = records(library).find((r) => r.stored.listing.id === id);
  const draft = drafts.get(id);
  const now = new Date().toISOString();
  let shown = library;
  if (stored && draft) {
    // Whether it may be shown to others does not matter here.
    const { command } = readDraft(library, id, stored.stored.listing, stored.source === OWN, { ...draft, edit: { ...draft.edit, visibility: "draft" } });
    if (command) shown = applyCommand(library, command, now);
  }
  const record = records(shown).find((r) => r.stored.listing.id === id);
  const swedish = buildPortal(shown, ENTRANCE, record ? [record.home] : []);
  const portal = locale === "sv" ? swedish : translatePortal(swedish, englishOf(shown, OVERRIDES_IN_ENGLISH));
  return (
    <>
      <div className={css.previewBar}>
        <p>{t.home.previewing}</p>
        <a href={href(`hem-${id}`)} className={css.second}>
          {t.home.closePreview}
        </a>
      </div>
      {portal.homes[0] ? <HomeView home={portal.homes[0]} agent={portal.agent} syncedAt={portal.syncedAt} now={now} /> : <p className={css.loading}>{t.homes.noPicture}</p>}
    </>
  );
}
