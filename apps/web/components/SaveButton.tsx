"use client";
import { sv } from "@ljuset/i18n";
import { toggleSaved, useSaved } from "@/lib/saved-store";
import { Icon } from "./Icon";
import css from "./SaveButton.module.css";

export function SaveButton({ id, address, compact }: { id: string; address: string; compact?: boolean }) {
  const saved = useSaved().includes(id);
  const word = saved ? sv.home.saved : sv.home.save;
  return (
    <button type="button" className={compact ? css.compact : css.save} aria-pressed={saved} aria-label={compact ? `${sv.home.save} ${address}` : undefined} onClick={() => toggleSaved(id)}>
      <Icon name="heart" filled={saved} />
      {!compact && word}
    </button>
  );
}
