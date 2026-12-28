"use client";
import { useState } from "react";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "../context";
import type { useDraft } from "../useDraft";
import studio from "../Studio.module.css";

/** Save and undo at the foot of a workshop, for everything that has been done to the home. */
export function SaveBar({ work, id }: { work: ReturnType<typeof useDraft>; id: string }) {
  const { busy, href } = useStudio();
  const { t, locale } = useStudioWords();
  const [stopped, setStopped] = useState(false);
  if (!work.dirty) return null;
  return (
    <div className={`${studio.bar} ${studio.wide}`}>
      <p role={stopped ? "alert" : undefined}>{stopped ? <a href={href(`hem-${id}`)}>{workshopTexts(locale).stopped}</a> : t.unsaved}</p>
      <button type="button" className={studio.second} onClick={work.reset} disabled={busy}>
        {t.undo}
      </button>
      <button type="button" className="action" disabled={busy} onClick={async () => setStopped(typeof (await work.save()) === "object")}>
        {busy ? t.saving : t.save}
      </button>
    </div>
  );
}
