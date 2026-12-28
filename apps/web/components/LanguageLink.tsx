"use client";
import Link from "next/link";
import { otherLocale } from "@ljuset/i18n";
import { localize } from "@/lib/routes";
import { PLACE_KEY } from "@/lib/place-script";
import { useWords } from "@/lib/words";
import css from "./LanguageLink.module.css";

/** Each language is a document of its own, so the place on the page is handed over. */
function rememberPlace() {
  try {
    sessionStorage.setItem(PLACE_KEY, String(scrollY));
  } catch {
    // Private browsing: the page opens from the top.
  }
}

/** Opens the same page in the other language, at the same place on the page. */
export function LanguageLink({ here }: { here: string }) {
  const { say, locale } = useWords();
  const other = otherLocale(locale);
  return (
    <Link href={localize(other, here)} prefetch={false} scroll={false} onClick={rememberPlace} lang={other} hrefLang={other} className={css.language}>
      <span className={css.long}>{say.language.switch}</span>
      <span className={css.short}>{say.language.short}</span>
      <span className="sr">, {say.language.label}</span>
    </Link>
  );
}
