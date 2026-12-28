"use client";
import { HomeView } from "@/views/HomeView";
import { useStudio, useStudioWords } from "./context";
import { previewed } from "./previewed";
import css from "./Studio.module.css";

/** The page exactly as a visitor would see it, with what Adam has typed but not saved. */
export default function Preview({ id }: { id: string }) {
  const { library, drafts, href } = useStudio();
  const { t, locale } = useStudioWords();
  const now = new Date().toISOString();
  const portal = previewed(library, id, drafts.get(id), locale);
  return (
    <>
      <header className={css.previewBar}>
        <p>{t.home.previewing}</p>
        <a href={href(`hem-${id}`)} className={css.second}>
          {t.home.closePreview}
        </a>
      </header>
      {portal.homes[0] ? <HomeView home={portal.homes[0]} agent={portal.agent} syncedAt={portal.syncedAt} now={now} /> : <p className={css.loading}>{t.homes.noPicture}</p>}
    </>
  );
}
