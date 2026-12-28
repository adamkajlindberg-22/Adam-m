"use client";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Area } from "@/components/Area";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Morph } from "@/components/Morph";
import { Altered } from "@/components/Altered";
import { Photo } from "@/components/Photo";
import { type HomeSummary, type Portal, summarize } from "@ljuset/domain";
import { useNotes, writeNote } from "@/lib/notes-store";
import { routes as base } from "@/lib/routes";
import { toggleSaved, useSaved } from "@/lib/saved-store";
import { Empty } from "./HomesView";
import { useWords } from "@/lib/words";
import css from "./SavedView.module.css";

const MOST = 4;
const extras = (h: HomeSummary) => h.mandatoryExtras.reduce((s, e) => s + e.monthly, 0);

export function SavedView({ portal }: { portal: Portal }) {
  const { say, format, routes } = useWords();
  const saved = useSaved();
  const notes = useNotes();
  const rows: [string, (h: HomeSummary) => ReactNode][] = [
    [say.saved.rows.status, (h) => say.status[h.status]],
    [say.facts.price, (h) => h.price && format.money(h.price)],
    [say.facts.perArea, (h) => h.price && h.livingArea && format.money(h.price / h.livingArea)],
    [say.home.money.feeWithExtras, (h) => h.monthlyFee && format.perMonth(h.monthlyFee + extras(h))],
    [say.home.money.operating, (h) => h.operatingCost && format.perYear(h.operatingCost)],
    [say.facts.area, (h) => h.livingArea && <Area value={h.livingArea} />],
    [say.facts.rooms, (h) => h.roomCount && format.decimal(h.roomCount)],
    [say.facts.floor, (h) => h.floor && say.facts.floorOf(h.floor, h.floors)],
    [say.home.house.rows.elevator, (h) => (h.elevator === undefined ? undefined : h.elevator ? say.home.house.yes : say.home.house.no)],
    [say.saved.rows.outside, (h) => (h.balcony ? say.saved.rows.balcony : h.patio ? say.saved.rows.patio : undefined)],
    [say.facts.built, (h) => h.builtYear],
    [say.facts.energy, (h) => h.energyClass],
    [say.saved.rows.debt, (h) => h.netDebt && h.livingArea && format.money(h.netDebt / h.livingArea)],
    [
      say.saved.rows.note,
      (h) => <textarea id={`note-${h.slug}`} rows={4} value={notes[h.id] ?? ""} onChange={(e) => writeNote(h.id, e.target.value)} aria-label={say.saved.note.label(h.address)} placeholder={say.saved.note.hint} />,
    ],
  ];
  const homes = useMemo(() => portal.homes.map(summarize), [portal.homes]);
  const mine = saved.flatMap((id) => homes.find((h) => h.id === id) ?? []);
  const shown = mine.slice(0, MOST);

  return (
    <>
      <Header here={base.saved} />
      <main id="innehall" className={css.page}>
        <h1>{shown.length ? say.saved.title : say.saved.empty.title}</h1>
        {shown.length === 0 ? (
          <Empty title="" text={say.saved.empty.text} action={say.saved.empty.action} href={routes.homes} />
        ) : (
          <>
            <p className="lead">{say.saved.text}</p>
            <div className={css.scroll} tabIndex={0} role="region" aria-label={say.saved.title}>
              <table>
                <thead>
                  <tr>
                    <td />
                    {shown.map((h) => (
                      <th key={h.id} scope="col">
                        <Link href={routes.home(h.slug)}>
                          <Morph slug={h.slug}>
                            <Photo picture={h.hero} sizes="22rem" focus={h.heroFocus} alt="" />
                            <Altered picture={h.hero} />
                          </Morph>
                          <span lang="sv">{h.address}</span>
                        </Link>
                        <button type="button" className="quiet" onClick={() => toggleSaved(h.id)} aria-label={say.saved.remove(h.address)}>
                          {say.saved.take}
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
                        <td key={h.id}>{value(h) || <span className="soft">{say.saved.missing}</span>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {mine.length > MOST && <p>{say.saved.full}</p>}
          </>
        )}
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}
