"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { HomeCard } from "@/components/HomeCard";
import { PortalMap } from "@/components/PortalMap";
import { type Portal, summarize } from "@ljuset/domain";
import { routes as base } from "@/lib/routes";
import { useWords } from "@/lib/words";
import css from "./HomesView.module.css";

const filters = {
  all: () => true,
  selling: (s: string) => s === "for-sale" || s === "bidding" || s === "reserved",
  coming: (s: string) => s === "coming",
  sold: (s: string) => s === "sold",
};
type Filter = keyof typeof filters;

/** Also stands in for the entrance when its homes are gone, so it is told which page it is. */
export function HomesView({ portal, here = base.homes }: { portal: Portal; here?: string }) {
  const { say, routes } = useWords();
  const homes = useMemo(() => portal.homes.map(summarize), [portal.homes]);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<"list" | "map">("list");
  const [picked, setPicked] = useState<string>();
  const shown = useMemo(() => homes.filter((h) => filters[filter](h.status)), [homes, filter]);
  const points = useMemo(() => shown.flatMap((h) => (h.position ? [{ id: h.id, label: h.address, ...h.position }] : [])), [shown]);
  const card = shown.find((h) => h.id === picked);

  return (
    <>
      <Header here={here} />
      <main id="innehall" className={css.page}>
        <div className={css.head}>
          <h1>{homes.length ? say.homes.title : say.homes.empty.title}</h1>
          {homes.length > 0 && (
            <div className={css.tools}>
              <div role="group" aria-label={say.homes.filter}>
                {(Object.keys(filters) as Filter[]).filter((f) => f !== "sold" || homes.some((h) => h.status === "sold")).map((f) => (
                  <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)}>
                    {say.homes[f]} <span>{homes.filter((h) => filters[f](h.status)).length}</span>
                  </button>
                ))}
              </div>
              <div role="group" aria-label={say.homes.view}>
                <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>
                  {say.homes.list}
                </button>
                <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}>
                  {say.homes.map}
                </button>
              </div>
            </div>
          )}
        </div>

        {homes.length === 0 ? (
          <Empty title="" text={say.homes.empty.text} action={say.homes.empty.action} href={routes.start} />
        ) : shown.length === 0 ? (
          <Empty title={say.homes.none.title} text={say.homes.none.text} action={say.homes.none.action} href={routes.key} />
        ) : view === "map" ? (
          <div className={css.map}>
            <PortalMap points={points} active={card?.id} onSelect={setPicked} interactive className={css.canvas} />
            <div className={css.picked} aria-live="polite">
              {card && <HomeCard key={card.id} home={card} />}
            </div>
          </div>
        ) : (
          <div className={css.cards}>
            {shown.map((h, i) => (
              <HomeCard key={h.id} home={h} lead={i === 0} priority={i === 0} />
            ))}
          </div>
        )}
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}

export function Empty({ title, text, action, href }: { title: string; text: string; action: string; href: string }) {
  return (
    <div className={css.empty}>
      {title && <h2>{title}</h2>}
      <p className="lead">{text}</p>
      <Link href={href} className="action">
        {action}
      </Link>
    </div>
  );
}
