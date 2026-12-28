"use client";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { HomeCard } from "@/components/HomeCard";
import { LeadForm } from "@/components/LeadForm";
import { Photo } from "@/components/Photo";
import { type Portal, summarize } from "@ljuset/domain";
import { BOOLI_PROFILE } from "./entrance/AgentScene";
import { BOOKING_URL } from "./entrance/KeyScene";
import { useWords } from "@/lib/words";
import { routes } from "@/lib/routes";
import css from "./AgentPage.module.css";

const PROFILE = "https://www.maklarringen.se/maklare/taby/maklare/adam-lindberg?status=0";

export function AgentPage({ portal }: { portal: Portal }) {
  const { say } = useWords();
  const { agent, homes } = portal;
  const t = say.agentPage;
  return (
    <>
      <Header here={routes.agent} />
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
        <section className={css.areas}>
          <h2>{t.areas}</h2>
          <ul>
            {t.areaNames.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </section>
        {homes.length > 0 && (
          <section className={css.homes}>
            <h2>{t.homes}</h2>
            <div>
              {homes.map((h) => (
                <HomeCard key={h.id} home={summarize(h)} />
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
