"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { HomeCard } from "@/components/HomeCard";
import { LeadForm } from "@/components/LeadForm";
import { Photo } from "@/components/Photo";
import { PortalMap } from "@/components/PortalMap";
import type { Cards, HomeSummary } from "@ljuset/domain";
import { BOOLI_PROFILE } from "./entrance/AgentScene";
import { BOOKING_URL } from "./entrance/KeyScene";
import { AREA_IDS, AREAS, type AreaId } from "@/lib/areas";
import { routes as base } from "@/lib/routes";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { useWords } from "@/lib/words";
import css from "./AgentPage.module.css";

const PROFILE = "https://www.maklarringen.se/maklare/taby/maklare/adam-lindberg?status=0";

export function AgentPage({ portal }: { portal: Cards }) {
  const { say } = useWords();
  const { agent, homes } = portal;
  const t = say.agentPage;
  return (
    <>
      <Header here={base.agent} />
      <main id="innehall">
        <section className={css.intro}>
          {agent?.portrait && <Photo picture={agent.portrait} sizes="(min-width: 48rem) 38vw, 100vw" priority className={css.portrait} />}
          <div className={css.text}>
            <h1>{agent?.name ?? say.agent}</h1>
            <p className="soft">{agent?.title}</p>
            {agent?.about.map((p, i) => (
              <p key={i} className={i === 0 ? "lead" : undefined}>
                {p}
              </p>
            ))}
            <address>
              {agent?.phone && <a href={`tel:${agent.phone.replace(/[^\d+]/g, "")}`}>{agent.phone}</a>}
              {agent?.email && <a href={`mailto:${agent.email}`}>{agent.email}</a>}
              <span className="soft">{t.office}</span>
            </address>
            <p className={css.links}>
              <a href={BOOLI_PROFILE} className="quiet" target="_blank" rel="noopener noreferrer">
                {say.entrance.agent.reviews}
              </a>
              <a href={PROFILE} className="quiet" target="_blank" rel="noopener noreferrer">
                {t.profile}
              </a>
            </p>
          </div>
        </section>
        {!!agent?.quotes.length && (
          <section className={css.voices}>
            <h2>{t.voices}</h2>
            <ul>
              {agent.quotes.map((q) => (
                <li key={q.id}>
                  <figure>
                    <blockquote>{q.text}</blockquote>
                    <figcaption>{q.author}</figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Areas homes={homes} />
        {homes.length > 0 && (
          <section className={css.homes}>
            <h2>{t.homes}</h2>
            <div>
              {homes.map((h) => (
                <HomeCard key={h.id} home={h} />
              ))}
            </div>
          </section>
        )}
        <section className={css.contact} data-light="night">
          <h2>{t.contact}</h2>
          <LeadForm kinds={["question", "valuation"]} calendarUrl={BOOKING_URL} />
        </section>
      </main>
      <Footer agent={agent} syncedAt={portal.syncedAt} />
    </>
  );
}

/** The five municipalities, as a list that moves the map. */
function Areas({ homes }: { homes: HomeSummary[] }) {
  const { say, routes, locale } = useWords();
  const t = say.agentPage;
  const [area, setArea] = useState<AreaId>();
  const points = useMemo(() => homes.flatMap((h) => (h.position ? [{ id: h.id, label: "", ...h.position }] : [])), [homes]);
  return (
    <section className={css.areas} aria-labelledby="omraden">
      <div className={css.places}>
        <h2 id="omraden">{t.areas}</h2>
        <ul>
          {AREA_IDS.map((id) => {
            const here = homes.filter((h) => h.municipality === AREAS[id].name).length;
            return (
              <li key={id}>
                <button type="button" aria-pressed={area === id} onClick={() => setArea(area === id ? undefined : id)}>
                  {t.areaNames[id]}
                </button>
                {here > 0 && <span>{t.homesHere(here)}</span>}
                {area === id && (
                  <Link href={routes.area(id)} className="quiet">
                    {knowledgeTexts(locale).areas.see(AREAS[id].name)}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <PortalMap points={points} areas area={area} interactive className={css.map} />
    </section>
  );
}
