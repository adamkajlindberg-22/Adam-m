"use client";
import type { Picture } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import css from "./Altered.module.css";

/** What stands on an altered picture, and who altered it. */
export function useAlteredWords() {
  const { say } = useWords();
  return (p?: Picture) => p?.altered && `${p.altered.ai ? say.home.walk.alteredByAi : say.home.walk.altered}: ${p.altered.what}`;
}

/** The label on a digitally altered picture. It goes wherever the picture goes, and says what is different. */
export function Altered({ picture, place = "right" }: { picture?: Picture; place?: "right" | "left" | "above" }) {
  const words = useAlteredWords()(picture);
  if (!words) return null;
  // The label that is part of the picture is hard to read when the picture is small. This one covers it.
  const mark = picture!.mark;
  return (
    <span className={css.label} data-place={place} data-marked={mark ? "" : undefined} style={mark && { minWidth: `${mark[0]}%`, minHeight: `${mark[1]}%` }}>
      {words}
    </span>
  );
}
