"use client";
import { toggleSaved, useSaved } from "@/lib/saved-store";
import { Icon } from "./Icon";
import { useWords } from "@/lib/words";
import css from "./SaveButton.module.css";

export function SaveButton({ id, address, compact }: { id: string; address: string; compact?: boolean }) {
  const { say } = useWords();
  const saved = useSaved().includes(id);
  const word = saved ? say.home.saved : say.home.save;
  return (
    <button type="button" className={compact ? css.compact : css.save} aria-pressed={saved} aria-label={compact ? `${say.home.save} ${address}` : undefined} onClick={() => toggleSaved(id)}>
      <Icon name="heart" filled={saved} />
      {!compact && word}
    </button>
  );
}
