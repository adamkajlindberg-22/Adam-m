"use client";
import { srcOf, srcSetOf } from "@/lib/src";
import { useStudio } from "./context";
import css from "./Studio.module.css";

/** A small picture. The text beside it says what it is of. A cut-out portrait has nothing behind it. */
export function Thumb({ id, sizes, alt = "", cutOut }: { id?: string; sizes: string; alt?: string; cutOut?: boolean }) {
  const { library } = useStudio();
  const p = id ? library.media[id] : undefined;
  if (!p) return <span className={css.noPicture} aria-hidden="true" />;
  return <img className={css.thumb} src={srcOf(p, 480)} srcSet={srcSetOf(p)} sizes={sizes} width={p.width} height={p.height} alt={alt} loading="lazy" decoding="async" style={cutOut ? undefined : { backgroundImage: `url(${p.blur})` }} />;
}
