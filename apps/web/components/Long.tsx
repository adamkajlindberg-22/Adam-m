"use client";
import { useId, useState, type ReactNode } from "react";
import { useWords } from "@/lib/words";
import css from "./Long.module.css";

/** How many characters show from the start, on a phone and on a larger screen. */
const FITS = { story: [420, 1100], area: [260, Infinity], list: [500, Infinity] } as const;

/** A long text shows how it begins. The rest is one press away, always there for a screen reader, and printed in full. */
export function Long({ chars, kind, rest, className, children }: { chars: number; kind: keyof typeof FITS; /** What the rest is called, when it is not a text. */ rest?: string; className?: string; children: ReactNode }) {
  const { say } = useWords();
  const [open, setOpen] = useState(false);
  const id = useId();
  // A text that is only a little too long is not worth a press.
  const [phone, wide] = FITS[kind].map((most) => chars > most * 1.25) as [boolean, boolean];
  return (
    <div className={css.long} data-kind={kind} data-phone={phone || undefined} data-wide={wide || undefined} data-open={open || undefined}>
      <div id={id} className={`${css.text} ${className ?? ""}`}>
        {children}
      </div>
      {(phone || wide) && (
        <button type="button" className={`quiet ${css.more}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {open ? say.home.less : (rest ?? say.home.whole)}
        </button>
      )}
    </div>
  );
}
