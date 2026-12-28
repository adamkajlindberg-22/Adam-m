"use client";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { useWords } from "@/lib/words";
import css from "@/components/SaveButton.module.css";

export function CopyLink() {
  const { say } = useWords();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={css.save}
      onClick={() =>
        navigator.clipboard?.writeText(location.href).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          },
          () => setCopied(false),
        )
      }
    >
      <Icon name="link" />
      <span aria-live="polite">{copied ? say.home.copied : say.home.share}</span>
    </button>
  );
}
