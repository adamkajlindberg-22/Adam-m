"use client";
import { useLayoutEffect, useState } from "react";
import css from "./Know.module.css";

/** Which part of a page is open. "/kalkyler#salja" opens the part "salja". */
export function usePart<T extends string>(parts: readonly T[], first: T) {
  const [open, setOpen] = useState<T>(first);
  useLayoutEffect(() => {
    const read = () => {
      const [, asked] = /(?:^#|--)([a-z]+)$/.exec(location.hash) ?? [];
      if (parts.includes(asked as T)) setOpen(asked as T);
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, [parts]);
  return [open, setOpen] as const;
}

export function Switch<T extends string>({ label, parts, names, open, onOpen, controls }: { label: string; parts: readonly T[]; names: Record<NoInfer<T>, string>; open: NoInfer<T>; onOpen(part: NoInfer<T>): void; controls: string }) {
  return (
    <div className={css.switch} role="group" aria-label={label}>
      {parts.map((x) => (
        <button key={x} type="button" aria-pressed={x === open} aria-controls={controls} onClick={() => onOpen(x)}>
          {names[x]}
        </button>
      ))}
    </div>
  );
}
