"use client";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Area } from "@/components/Area";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Morph } from "@/components/Morph";
import { Altered } from "@/components/Altered";
import { Photo } from "@/components/Photo";
import type { Cards, HomeSummary, LendingRules } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { useMe } from "@/client/me";
import { setPrice, useNumbers } from "@/lib/numbers-store";
import type { Spot } from "@/lib/places-store";
import { useNotes, writeNote } from "@/lib/notes-store";
import { routes as base } from "@/lib/routes";
import { toggleSaved, useSaved } from "@/lib/saved-store";
import { Empty } from "./HomesView";
import { costOfHome } from "./know/BuyCalculator";
import { Places, useFar, usePlaces } from "./know/Places";
import { useWords } from "@/lib/words";
import css from "./SavedView.module.css";

const MOST = 4;
const extras = (h: HomeSummary) => h.mandatoryExtras.reduce((s, e) => s + e.monthly, 0);

const digits = (s: string) => Number(s.replace(/\D/g, "").slice(0, 9)) || 0;

/** Up to four homes beside each other, counted with the same figures and measured from the same places. */
export function SavedView({ portal, rules, known }: { portal: Cards; rules: LendingRules; known: Spot[] }) {
  const { say, format, routes, locale } = useWords();
  const { compare: k, buy } = knowledgeTexts(locale);
  const { person } = useMe();
  const saved = useSaved();
  const counted = useNumbers();
  const spots = usePlaces();
  const far = useFar();
  const notes = useNotes();
  const rows: [string, (h: HomeSummary) => ReactNode][] = [
    [say.saved.rows.status, (h) => say.status[h.status]],
    [say.facts.price, (h) => h.price && format.money(h.price)],
    [
      k.monthly,
      (h) => {
        const { price, cost } = costOfHome(h, counted, rules);
        return (
          <>
            {price ? <strong className={css.sum}>{format.money(cost.total)}</strong> : <span className="soft">{k.monthlyNone}</span>}
            {price > 0 && h.operatingCost === undefined && <span className={css.without}>{buy.noOperating}</span>}
            <label className={css.price}>
              <span>{k.price}</span>
              <input inputMode="numeric" autoComplete="off" aria-label={k.priceFor(h.address)} value={price ? format.number(price) : ""} onChange={(e) => setPrice(h.id, digits(e.target.value) || undefined)} />
            </label>
          </>
        );
      },
    ],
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
    ...spots.map((p): [string, (h: HomeSummary) => ReactNode] => [k.to(p.name), (h) => far(h, p)]),
    [say.saved.rows.debt, (h) => h.netDebt && h.livingArea && format.money(h.netDebt / h.livingArea)],
    [
      say.saved.rows.note,
      (h) => <textarea id={`note-${h.slug}`} rows={4} value={notes[h.id] ?? ""} onChange={(e) => writeNote(h.id, e.target.value)} aria-label={say.saved.note.label(h.address)} placeholder={say.saved.note.hint} />,
    ],
  ];
  const { homes } = portal;
  const mine = saved.flatMap((id) => homes.find((h) => h.id === id) ?? []);
  const shown = mine.slice(0, MOST);

  return (
    <>
      <Header here={base.saved} />
      <main id="innehall" className={css.page}>
        <h1>{shown.length ? k.title : say.saved.empty.title}</h1>
        {shown.length === 0 ? (
          <Empty title="" text={say.saved.empty.text} action={say.saved.empty.action} href={routes.homes} />
        ) : (
          <>
            <p className="lead">{person ? k.textIn : k.text}</p>
            <p>
              {counted.down === undefined ? k.withLeast(format.percent((counted.interest ?? rules.usual.interest) / 100, 2)) : k.withNumbers(format.percent((counted.interest ?? rules.usual.interest) / 100, 2), format.money(counted.down))}.{" "}
              <Link href={routes.calculators} className="quiet">
                {k.change}
              </Link>
            </p>
            <div className={css.scroll} tabIndex={0} role="region" aria-label={k.title}>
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
            <Places known={known} />
          </>
        )}
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}
