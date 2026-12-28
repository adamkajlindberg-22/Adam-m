"use client";
import Link from "next/link";
import { useMemo } from "react";
import { pageOf, type Cards } from "@ljuset/domain";
import type { Metric } from "@ljuset/domain/areas";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { PortalMap } from "@/components/PortalMap";
import { AREA_IDS, AREAS, type AreaId } from "@/lib/areas";
import { routes as base } from "@/lib/routes";
import { useWords } from "@/lib/words";
import { figure } from "./know/figure";
import css from "./know/Know.module.css";

export type AreaFigures = Record<AreaId, Metric[]>;
/** Crime is left out here. Set beside each other, such figures would read as a ranking. */
export const SIDE_BY_SIDE = ["population", "population_density", "dwellings_houses", "dwellings_multi", "new_dwellings_total", "house_avg_price", "municipal_tax_rate_2026"];

export function AreasView({ portal, figures }: { portal: Cards; figures: AreaFigures }) {
  const { say, format, locale, routes } = useWords();
  const k = knowledgeTexts(locale);
  const points = useMemo(() => portal.homes.flatMap((h) => (h.position ? [{ id: h.id, label: "", ...h.position }] : [])), [portal.homes]);
  // By name and nothing else.
  const areas = [...AREA_IDS].sort((a, b) => AREAS[a].name.localeCompare(AREAS[b].name, "sv"));
  const rows = SIDE_BY_SIDE.flatMap((key) => {
    const first = figures[areas[0]!].find((m) => m.key === key);
    return first ? [{ key, first }] : [];
  });
  const source = rows[0]?.first.source;
  return (
    <>
      <Header here={base.areas} />
      <main id="innehall" className={css.page}>
        <div className={css.head}>
          <h1>{k.areas.title}</h1>
          <p className="lead">{k.areas.text}</p>
        </div>
        <div className={css.areas}>
          <PortalMap points={points} areas interactive className={css.map} />
          <ul className={css.list}>
            {areas.map((id) => {
              const here = portal.homes.filter((h) => h.municipality === AREAS[id].name).length;
              return (
                <li key={id}>
                  <Link href={routes.area(id)}>
                    <strong>{say.agentPage.areaNames[id]}</strong>
                    {here > 0 && <span>{say.agentPage.homesHere(here)}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <section className={css.section}>
          <h2 id="sida">{k.areas.side}</h2>
          <div className={css.scroll} tabIndex={0} role="region" aria-labelledby="sida">
            <table className={css.table}>
              <thead>
                <tr>
                  <th scope="col">{k.areas.figure}</th>
                  {areas.map((id) => (
                    <th key={id} scope="col" data-number="">
                      {AREAS[id].name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ key, first }) => (
                  <tr key={key}>
                    <th scope="row">
                      {first.label[locale]}
                      <small>{k.areas.period(first.period)}</small>
                    </th>
                    {areas.map((id) => {
                      const m = figures[id].find((x) => x.key === key);
                      return (
                        <td key={id} data-number="">
                          {m ? figure(m, locale, format) : <span className="soft">{say.saved.missing}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {source && (
            <p className={css.origin}>
              {k.source.title}:{" "}
              <a href={pageOf(source)} target="_blank" rel="noopener noreferrer">
                {source.publisher}
              </a>
              , {k.source.checked(format.date(new Date(`${source.checkedAt}T12:00:00Z`)))}
            </p>
          )}
        </section>
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}
