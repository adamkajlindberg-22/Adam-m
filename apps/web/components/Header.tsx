"use client";
import Link from "next/link";
import { useRef } from "react";
import { sv } from "@ljuset/i18n";
import { chooseKind } from "@/lib/lead-kind";
import { routes } from "@/lib/routes";
import { useSaved } from "@/lib/saved-store";
import { Icon } from "./Icon";
import css from "./Header.module.css";

const links = [
  [routes.homes, sv.nav.homes],
  [routes.agent, sv.nav.agent],
  [routes.saved, sv.nav.saved],
] as const;

/** `over` lays the header on the opening picture. */
export function Header({ over }: { over?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saved = useSaved().length;
  const close = () => dialog.current?.close();
  const label = (href: string, text: string) => (href === routes.saved && saved ? `${text} (${saved})` : text);

  return (
    <header className={over ? `${css.header} ${css.over}` : css.header}>
      <Link href={routes.start} className={css.brand} aria-label={`${sv.brand}, ${sv.nav.start.toLowerCase()}`}>
        {sv.brand}
      </Link>
      <nav className={css.nav} aria-label={sv.nav.menu}>
        {links.map(([href, text]) => (
          <Link key={href} href={href}>
            {label(href, text)}
          </Link>
        ))}
        <Link href={routes.key} className={css.key} onClick={() => chooseKind("valuation")}>
          {sv.nav.valuation}
        </Link>
      </nav>
      <button type="button" className={css.menu} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <span className="sr">{sv.nav.menu}</span>
        <Icon name="menu" />
      </button>
      <dialog ref={dialog} className={css.sheet} data-light="night" aria-label={sv.nav.menu}>
        <button type="button" className={css.close} onClick={close}>
          <span className="sr">{sv.nav.close}</span>
          <Icon name="close" />
        </button>
        <nav aria-label={sv.nav.menu}>
          <ul>
            {links.map(([href, text]) => (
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
          {sv.nav.valuation}
        </Link>
      </dialog>
    </header>
  );
}
