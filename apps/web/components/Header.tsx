"use client";
import Link from "next/link";
import { useRef } from "react";
import { chooseKind } from "@/lib/lead-kind";
import { useSaved } from "@/lib/saved-store";
import { AppearanceButton, AppearanceChoice } from "./Appearance";
import { Icon } from "./Icon";
import { LanguageLink } from "./LanguageLink";
import { useMe } from "@/client/me";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { useWords } from "@/lib/words";
import css from "./Header.module.css";

interface Props {
  /** The address of this page without a language, so the other language opens the same page. */
  here: string;
  /** Lays the header on the opening picture. */
  over?: boolean;
}

export function Header({ here, over }: Props) {
  const { say, routes, locale } = useWords();
  const know = knowledgeTexts(locale).nav;
  const dialog = useRef<HTMLDialogElement>(null);
  const saved = useSaved().length;
  const { who } = useMe();
  const close = () => dialog.current?.close();
  const links = [
    [routes.homes, say.nav.homes],
    [routes.areas, know.areas],
    [routes.ask, know.ask],
    [routes.agent, say.nav.agent],
    [routes.saved, say.nav.saved],
    who === "staff" ? [routes.studio, say.nav.studio] : who === "client" ? [routes.room, say.nav.room] : [routes.signIn, say.nav.signIn],
  ] as const;
  /** The menu has room for one more than the row does. */
  const all = [...links.slice(0, 3), [routes.calculators, know.calculators] as const, ...links.slice(3)];
  const label = (href: string, text: string) => (href === routes.saved && saved ? `${text} (${saved})` : text);

  return (
    <header className={over ? `${css.header} ${css.over}` : css.header}>
      <Link href={routes.start} className={css.brand} aria-label={`${say.brand}, ${say.nav.start.toLowerCase()}`}>
        {say.brand}
      </Link>
      <nav className={css.nav} aria-label={say.nav.menu}>
        {links.map(([href, text]) => (
          <Link key={href} href={href}>
            {label(href, text)}
          </Link>
        ))}
      </nav>
      <div className={css.switches}>
        <LanguageLink here={here} />
        <AppearanceButton />
      </div>
      <Link href={routes.key} className={css.key} onClick={() => chooseKind("valuation")}>
        {say.nav.valuation}
      </Link>
      <button type="button" className={css.menu} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <span className="sr">{say.nav.menu}</span>
        <Icon name="menu" />
      </button>
      <dialog ref={dialog} className={css.sheet} aria-label={say.nav.menu}>
        <button type="button" className={css.close} onClick={close}>
          <span className="sr">{say.nav.close}</span>
          <Icon name="close" />
        </button>
        <nav aria-label={say.nav.menu}>
          <ul>
            {all.map(([href, text]) => (
              <li key={href}>
                <Link href={href} onClick={close}>
                  {label(href, text)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link
          href={routes.key}
          className="action"
          onClick={() => {
            chooseKind("valuation");
            close();
          }}
        >
          {say.nav.valuation}
        </Link>
        <AppearanceChoice />
      </dialog>
    </header>
  );
}
