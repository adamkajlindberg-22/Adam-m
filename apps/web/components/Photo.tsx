// On the client side on purpose: a page fetched in advance then brings its words but not its pictures.
"use client";
import type { CSSProperties } from "react";
import type { Picture } from "@ljuset/domain";
import { srcOf, srcSetOf } from "@/lib/src";

interface Props {
  picture: Picture;
  /** How wide the picture is shown, in the `sizes` syntax. */
  sizes: string;
  /** For the one picture that opens the page. */
  priority?: boolean;
  focus?: [number, number];
  className?: string;
  style?: CSSProperties;
  /** Empty when the picture only repeats what the text beside it says. */
  alt?: string;
}

export function Photo({ picture: p, sizes, priority, focus, className, style, alt }: Props) {
  return (
    <img
      src={srcOf(p, 960)}
      srcSet={srcSetOf(p)}
      sizes={sizes}
      width={p.width}
      height={p.height}
      alt={alt ?? p.alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding={priority ? "sync" : "async"}
      className={className}
      style={{ backgroundImage: p.blur ? `url(${p.blur})` : undefined, objectPosition: focus && `${focus[0]}% ${focus[1]}%`, ...style }}
    />
  );
}
