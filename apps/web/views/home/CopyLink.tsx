"use client";
import { useState } from "react";
import { sv } from "@ljuset/i18n";
import { Icon } from "@/components/Icon";
import css from "@/components/SaveButton.module.css";

export function CopyLink() {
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
      <span aria-live="polite">{copied ? sv.home.copied : sv.home.share}</span>
    </button>
  );
}
