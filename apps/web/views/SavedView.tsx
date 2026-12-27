"use client";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { format, sv } from "@ljuset/i18n";
import { Area } from "@/components/Area";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Morph } from "@/components/Morph";
import { Photo } from "@/components/Photo";
import type { HomeSummary, Portal } from "@/lib/model";
import { summarize } from "@/lib/portal";
import { routes } from "@/lib/routes";
import { toggleSaved, useSaved } from "@/lib/saved-store";
import { Empty } from "./HomesView";
import css from "./SavedView.module.css";

const MOST = 4;
const extras = (h: HomeSummary) => h.mandatoryExtras.reduce((s, e) => s + e.monthly, 0);

const rows: [string, (h: HomeSummary) => ReactNode][] = [
  ["Läge i försäljningen", (h) => sv.status[h.status]],
  [sv.facts.price, (h) => h.price && format.money(h.price)],
  [sv.home.money.feeWithExtras, (h) => h.monthlyFee && format.perMonth(h.monthlyFee + extras(h))],
  [sv.home.money.operating, (h) => h.operatingCost && format.perYear(h.operatingCost)],
  [sv.facts.area, (h) => h.livingArea && <Area value={h.livingArea} />],
  [sv.facts.rooms, (h) => h.roomCount && format.decimal(h.roomCount)],
  [sv.facts.floor, (h) => h.floor && sv.facts.floorOf(h.floor, h.floors)],
  [sv.home.house.rows.elevator, (h) => (h.elevator === undefined ? undefined : h.elevator ? sv.home.house.yes : sv.home.house.no)],
  ["Ute", (h) => (h.balcony ? "Balkong" : h.patio ? "Uteplats" : undefined)],
  [sv.facts.built, (h) => h.builtYear],
  [sv.facts.energy, (h) => h.energyClass],
  ["Föreningens lån per kvadratmeter", (h) => h.netDebt && h.livingArea && format.money(h.netDebt / h.livingArea)],
];

export function SavedView({ portal }: { portal: Portal }) {
  const saved = useSaved();
  const homes = useMemo(() => portal.homes.map(summarize), [portal.homes]);
  const mine = saved.flatMap((id) => homes.find((h) => h.id === id) ?? []);
  const shown = mine.slice(0, MOST);

  return (
    <>
      <Header />
      <main id="innehall" className={css.page}>
        <h1>{shown.length ? sv.saved.title : sv.saved.empty.title}</h1>
        {shown.length === 0 ? (
          <Empty title="" text={sv.saved.empty.text} action={sv.saved.empty.action} href={routes.homes} />
        ) : (
          <>
            <p className="lead">{sv.saved.text}</p>
            <div className={css.scroll} tabIndex={0} role="region" aria-label={sv.saved.title}>
              <table>
                <thead>
                  <tr>
                    <td />
                    {shown.map((h) => (
                      <th key={h.id} scope="col">
                        <Link href={routes.home(h.slug)}>
                          <Morph slug={h.slug}>
                            <Photo picture={h.hero} sizes="22rem" focus={h.heroFocus} alt="" />
                          </Morph>
                          <span>{h.address}</span>
                        </Link>
                        <button type="button" className="quiet" onClick={() => toggleSaved(h.id)} aria-label={sv.saved.remove(h.address)}>
                          Ta bort
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, value]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {shown.map((h) => (
                        <td key={h.id}>{value(h) || <span className="soft">{sv.saved.missing}</span>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {mine.length > MOST && <p>{sv.saved.full}</p>}
          </>
        )}
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}
