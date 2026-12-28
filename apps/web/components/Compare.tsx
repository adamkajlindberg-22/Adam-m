"use client";
import { useState, type CSSProperties, type ReactNode } from "react";
import css from "./Compare.module.css";

/** Before and after over each other, with a line to pull between them. It is a slider, so it works with the arrow keys too. */
export function Compare({ before, after, words }: { before: ReactNode; after: ReactNode; words: { before: string; after: string; slider: string } }) {
  const [at, setAt] = useState(50);
  return (
    <div className={css.compare} style={{ "--at": `${at}%` } as CSSProperties}>
      {after}
      <div className={css.before}>{before}</div>
      <span data-side="before" data-gone={at < 18 || undefined}>{words.before}</span>
      <span data-side="after" data-gone={at > 82 || undefined}>{words.after}</span>
      <input type="range" min={0} max={100} value={at} aria-label={words.slider} aria-valuetext={`${at} %`} onChange={(e) => setAt(Number(e.target.value))} />
    </div>
  );
}
