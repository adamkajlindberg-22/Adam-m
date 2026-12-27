"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { sv } from "@ljuset/i18n";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { HomeCard } from "@/components/HomeCard";
import { PortalMap } from "@/components/PortalMap";
import { summarize } from "@/lib/portal";
import type { Portal } from "@/lib/model";
import { routes } from "@/lib/routes";
import css from "./HomesView.module.css";

const filters = {
  all: { label: sv.homes.all, test: () => true },
  selling: { label: sv.homes.selling, test: (s: string) => s === "for-sale" || s === "bidding" },
  coming: { label: sv.homes.coming, test: (s: string) => s === "coming" },
};
type Filter = keyof typeof filters;

export function HomesView({ portal }: { portal: Portal }) {
  const homes = useMemo(() => portal.homes.map(summarize), [portal.homes]);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<"list" | "map">("list");
  const [picked, setPicked] = useState<string>();
  const shown = useMemo(() => homes.filter((h) => filters[filter].test(h.status)), [homes, filter]);
  const points = useMemo(() => shown.flatMap((h) => (h.position ? [{ id: h.id, label: h.address, ...h.position }] : [])), [shown]);
  const card = shown.find((h) => h.id === picked);

  return (
    <>
      <Header />
      <main id="innehall" className={css.page}>
        <div className={css.head}>
          <h1>{homes.length ? sv.homes.title : sv.homes.empty.title}</h1>
          {homes.length > 0 && (
            <div className={css.tools}>
              <div role="group" aria-label={sv.homes.filter}>
                {(Object.keys(filters) as Filter[]).map((f) => (
                  <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)}>
                    {filters[f].label} <span>{homes.filter((h) => filters[f].test(h.status)).length}</span>
                  </button>
                ))}
              </div>
              <div role="group" aria-label={sv.homes.view}>
                <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>
                  {sv.homes.list}
                </button>
                <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}>
                  {sv.homes.map}
                </button>
              </div>
            </div>
          )}
        </div>

        {homes.length === 0 ? (
          <Empty title="" text={sv.homes.empty.text} action={sv.homes.empty.action} href={routes.start} />
        ) : shown.length === 0 ? (
          <Empty title={sv.homes.none.title} text={sv.homes.none.text} action={sv.homes.none.action} href={routes.key} />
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
