"use client";
import { useEffect, useId, useRef, useState } from "react";
import { clearDue, records } from "@ljuset/domain";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { Icon } from "@/components/Icon";
import { useStudio, useStudioWords } from "./context";
import { usePages } from "./people/More";
import css from "./Find.module.css";

interface Found {
  to: string;
  name: string;
  detail?: string;
  /** Shown before anything has been typed. */
  first?: boolean;
  numbers?: string;
}
const digits = (t: string) => t.replace(/\D/g, "").replace(/^(46|0)/, "");
const plain = (t: string) => t.toLocaleLowerCase("sv");

/** Straight to a home, a client or a tool, from anywhere in the Studio. */
export default function Find({ onClose }: { onClose(): void }) {
  const { library, circle, href, may } = useStudio();
  const { t, p, say, locale } = useStudioWords();
  const { find: w } = t;
  const { head: tools } = workshopTexts(locale);
  const pages = usePages();
  const dialog = useRef<HTMLDialogElement>(null);
  const [asked, setAsked] = useState("");
  const id = useId();
  useEffect(() => dialog.current?.showModal(), []);

  const homes: Found[] = !may("homes")
    ? []
    : records(library).flatMap((r) => [
        { to: `hem-${r.home.id}`, name: r.home.address, detail: r.state === "open" ? say.status[r.home.status] : t.homes.states[r.state], first: r.state === "open" || r.state === "draft" },
        ...(["pictures", "text", "regi", "film", "inlagg"] as const).map((x) => ({ to: x === "pictures" ? `hem-${r.home.id}.pictures` : `${x}-${r.home.id}`, name: r.home.address, detail: tools[x] })),
      ]);
  const clients: Found[] = !may("clients")
    ? []
    : clearDue(circle, new Date().toISOString())
        .people.filter((x) => !x.roles.includes("owner"))
        .map((x) => ({ to: `kund-${x.id}`, name: x.name, detail: x.email ?? x.phone, numbers: digits(x.phone ?? "") }));
  const views: Found[] = [
    ["", t.nav.tasks],
    ...(may("homes") ? [["bostader", t.nav.homes], ["ny", t.homes.add]] : []),
    ...(may("clients") ? [["kunder", p.nav.clients], ["bjud-in", t.start.invite], ["intag-nytt", t.start.intake]] : []),
    ...(may("viewings") ? [["visningar", p.nav.viewings]] : []),
    ...pages.map(([to, name]) => [to, name]),
  ].map(([to, name]) => ({ to: to!, name: name!, first: true }));

  const words = plain(asked).split(/\s+/).filter(Boolean);
  const number = digits(asked);
  const found = (list: Found[], most: number) =>
    list.filter((x) => (words.length ? words.every((q) => plain(`${x.name} ${x.detail ?? ""}`).includes(q)) || (number.length > 2 && !!x.numbers?.includes(number)) : x.first)).slice(0, most);
  const groups = [
    [w.homes, found(homes, 8)],
    [w.clients, found(clients, 8)],
    [w.pages, found(views, words.length ? 8 : 20)],
  ] as const;
  const any = groups.some(([, list]) => list.length);

  /** The arrows go through what was found, and Enter in the field opens the first. */
  function keys(e: React.KeyboardEvent<HTMLElement>) {
    const links = [...(dialog.current?.querySelectorAll<HTMLAnchorElement>("ul a") ?? [])];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === "Enter" && at < 0 && (e.target as Element).matches("input")) {
      e.preventDefault();
      if (words.length) links[0]?.click();
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const next = at + (e.key === "ArrowDown" ? 1 : -1);
    if (next < 0) dialog.current?.querySelector("input")?.focus();
    else links[Math.min(next, links.length - 1)]?.focus();
  }
  return (
    <dialog ref={dialog} className={css.find} aria-label={w.title} onClose={onClose} onKeyDown={keys} onClick={(e) => (e.target === e.currentTarget || (e.target as Element).closest("ul a")) && dialog.current?.close()}>
      <div>
        <div className={css.field}>
          <Icon name="search" />
          <input id={id} type="text" inputMode="search" autoFocus autoComplete="off" enterKeyHint="go" value={asked} aria-label={w.title} placeholder={w.label} onChange={(e) => setAsked(e.target.value)} />
          <button type="button" aria-label={w.close} onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <div className={css.found}>
          {groups.map(
            ([title, list]) =>
              list.length > 0 && (
                <section key={title}>
                  <h2>{title}</h2>
                  <ul>
                    {list.map((x) => (
                      <li key={x.to}>
                        <a href={href(x.to)}>
                          <span>{x.name}</span>
                          {x.detail && <span className="soft">{x.detail}</span>}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}
          <p role="status">{!any && w.none}</p>
        </div>
      </div>
    </dialog>
  );
}
