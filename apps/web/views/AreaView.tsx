"use client";
import Link from "next/link";
import { useMemo } from "react";
import { pageOf, type Cards, type RateSource } from "@ljuset/domain";
import type { AreaFacts, Metric } from "@ljuset/domain/areas";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { HomeCard } from "@/components/HomeCard";
import { PortalMap } from "@/components/PortalMap";
import { AREAS, type AreaId } from "@/lib/areas";
import { askAbout } from "@/lib/ask-store";
import { routes as base } from "@/lib/routes";
import { useWords } from "@/lib/words";
import { figure, isCrime } from "./know/figure";
import css from "./know/Know.module.css";

export interface AreaPage {
  id: AreaId;
  facts: AreaFacts;
  /** The same crime figures for the whole country, so that a number has something to stand beside. */
  country: Metric[];
  schoolSource: RateSource;
  placeSource: RateSource;
  words?: string;
}

/** Figures that the concierge can give but that say little to someone looking for a home. */
const SMALL = ["dwellings_other_buildings", "dwellings_special"];

export function AreaView({ portal, page }: { portal: Cards; page: AreaPage }) {
  const { say, format, locale, routes } = useWords();
  const k = knowledgeTexts(locale);
  const t = k.areas;
  const { id, facts } = page;
  const homes = portal.homes.filter((h) => h.municipality === AREAS[id].name);
  const stations = useMemo(() => facts.stations.toSorted((a, b) => a.name.localeCompare(b.name, "sv")), [facts.stations]);
  const stops = useMemo(() => stations.map((s) => ({ id: s.name, label: s.name, lat: s.lat, lng: s.lng })), [stations]);
  const figures = facts.metrics.filter((m) => !isCrime(m) && !SMALL.includes(m.key));
  const crimes = facts.metrics.filter(isCrime);
  const checked = (s: RateSource) => k.source.checked(format.date(new Date(`${s.checkedAt}T12:00:00Z`)));
  const from = (m: Metric) => (
    <>
      {t.period(m.period)},{" "}
      <a href={pageOf(m.source)} title={m.source.title} target="_blank" rel="noopener noreferrer">
        {m.source.publisher}
      </a>
    </>
  );
  return (
    <>
      <Header here={base.area(id)} />
      <main id="innehall" className={css.page}>
        <div className={css.head}>
          <h1>{say.agentPage.areaNames[id]}</h1>
          {page.words && (
            <p className="lead" aria-label={t.words}>
              {page.words}
            </p>
          )}
          <p>
            <Link href={routes.ask} className="quiet" onClick={() => askAbout({})}>
              {t.ask}
            </Link>
          </p>
        </div>

        <section className={css.section}>
          <h2>{t.homes}</h2>
          {homes.length ? (
            <div className={css.cards}>
              {homes.map((h, i) => (
                <HomeCard key={h.id} home={h} priority={i === 0} />
              ))}
            </div>
          ) : (
            <p className="lead">{t.homesNone}</p>
          )}
        </section>

        <section className={css.section} data-wide="">
          <h2>{t.figures}</h2>
          <dl className={css.figures}>
            {figures.map((m) => (
              <div key={m.key}>
                <dt>{m.label[locale]}</dt>
                <dd>{figure(m, locale, format)}</dd>
                <dd>{from(m)}</dd>
              </div>
            ))}
          </dl>
        </section>

        {facts.stations.length > 0 && (
          <section className={css.section} data-wide="">
            <div>
              <h2>{t.travel}</h2>
              <p className="soft">{t.travelText}</p>
              <ul className={css.spots}>
                {stations.map((s) => (
                  <li key={s.name}>
                    {s.name} <span>{s.kind === "boat" ? t.boat.toLowerCase() : ""}</span>
                  </li>
                ))}
              </ul>
              <p className={css.origin}>{t.mapSource}</p>
            </div>
            <PortalMap points={stops} interactive className={css.stops} />
          </section>
        )}

        {facts.schools.length > 0 && (
          <section className={css.section} data-wide="">
            <div>
              <h2>{t.schools}</h2>
              <p className="soft">{t.schoolsText}</p>
              <p className={css.origin}>
                <a href={pageOf(page.schoolSource)} target="_blank" rel="noopener noreferrer">
                  {page.schoolSource.publisher}, {page.schoolSource.title}
                </a>
                , {checked(page.schoolSource)}
              </p>
            </div>
            <ul className={css.spots}>
              {facts.schools.map((s) => (
                <li key={s.id}>
                  {s.name}
                  <br />
                  <span>{[s.years, t.principal[s.principal] ?? s.principal].filter(Boolean).join(", ")}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {crimes.length > 0 && (
          <section className={css.section} data-wide="">
            <div>
              <h2>{t.crime}</h2>
              <p className="soft">{t.crimeText}</p>
            </div>
            <dl className={css.figures}>
              {crimes.map((m) => {
                const all = page.country.find((x) => x.key === m.key);
                return (
                  <div key={m.key}>
                    <dt>{m.label[locale]}</dt>
                    <dd>{figure(m, locale, format)}</dd>
                    <dd>
                      {all && `${t.country} ${figure(all, locale, format)}. `}
                      {from(m)}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        )}
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}
