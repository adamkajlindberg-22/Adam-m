"use client";
import { Icon } from "@/components/Icon";
import { useWords } from "@/lib/words";
import css from "@/components/SaveButton.module.css";

/** A fact sheet to take along: the print styles show the facts and leave out the tools. */
export function PrintButton() {
  const { say } = useWords();
  return (
    <button
      type="button"
      className={css.save}
      onClick={() => {
        // A printed page cannot be unfolded.
        for (const d of document.querySelectorAll("details")) d.open = true;
        print();
      }}
    >
      <Icon name="print" />
      {say.home.print}
    </button>
  );
}
