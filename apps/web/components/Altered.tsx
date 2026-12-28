"use client";
import type { Picture } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import css from "./Altered.module.css";

/** The label on a digitally altered picture. It goes wherever the picture goes, and says what is different. */
export function Altered({ picture, place = "right" }: { picture?: Picture; place?: "right" | "left" | "above" }) {
  const { say } = useWords();
  if (!picture?.altered) return null;
  return (
    <span className={css.label} data-place={place}>
      {say.home.walk.altered}: {picture.altered.what}
    </span>
  );
}
