"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AgentView, HomeSummary, Intake, Picture } from "@ljuset/domain";
import type { NearPlaces } from "@ljuset/domain/areas";
import { firstName } from "@ljuset/i18n/client";
import { sellingTexts } from "@ljuset/i18n/selling";
import { Altered } from "@/components/Altered";
import { DayArc } from "@/components/DayArc";
import { Photo } from "@/components/Photo";
import { PortalMap } from "@/components/PortalMap";
import { BOOLI_PROFILE } from "@/views/entrance/AgentScene";
import { SunPath } from "@/views/home/SunPath";
import { VoicePlayer } from "../Voice";
import { useClientWords } from "../words";
import own from "./Presentation.module.css";

export interface PresentationProps {
  intake: Intake;
  name: string;
  agent?: AgentView;
  /** The home that shows what a finished presentation looks like. */
  example?: HomeSummary;
  near?: NearPlaces;
  now: string;
  /** The address of a picture or a voice message that belongs to this presentation. */
  file: (id: string) => string;
  children?: ReactNode;
}

/** What Adam would do with this very home. It is made without a photographer, so what it shows is light, place and plan. */
export function Presentation({ intake: i, name, agent, example, near, now, file, children }: PresentationProps) {
  const { t, say, format, locale, routes } = useClientWords();
  const all = sellingTexts(locale);
  const w = all.presentation;
  const has = (part: Intake["without"][number]) => !i.without.includes(part);
  const facts: [string, ReactNode][] = [
    ...(i.rooms ? [[say.facts.rooms, format.decimal(i.rooms)] as [string, ReactNode]] : []),
    ...(i.livingArea ? [[say.facts.area, `${format.decimal(i.livingArea)} m²`] as [string, ReactNode]] : []),
    ...(i.floor !== undefined ? [[w.facts.floor, format.decimal(i.floor)] as [string, ReactNode]] : []),
    ...(i.builtYear ? [[w.facts.built, String(i.builtYear)] as [string, ReactNode]] : []),
    ...(i.elevator !== undefined ? [[w.facts.elevator, i.elevator ? w.facts.yes : w.facts.no] as [string, ReactNode]] : []),
    ...(i.outdoor !== undefined ? [[w.facts.outdoor, i.outdoor ? w.facts.yes : w.facts.no] as [string, ReactNode]] : []),
  ];
  const quotes = has("reviews") ? (agent?.quotes ?? []).filter((q) => i.quotes.includes(q.id)) : [];
  const meeting = i.meeting && i.meeting > now ? new Date(i.meeting) : undefined;
  const onMap = has("place") && !!i.position;
  return (
    <>
      <section className={own.opening} data-map={onMap || undefined}>
        {onMap && <PortalMap points={[{ id: "home", label: i.address, ...i.position! }]} active="home" high interactive className={own.map} />}
        <div className={own.words}>
          <h1>{w.opening(firstName(name))}</h1>
          <p className="lead" lang="sv">
            {i.address}
            {/* Many write the town in the address, and then it is not said twice. */}
            {i.area && !i.address.toLocaleLowerCase("sv").includes(say.agentPage.areaNames[i.area].toLocaleLowerCase("sv")) && `, ${say.agentPage.areaNames[i.area]}`}
          </p>
          {meeting && <p>{w.meeting(format.day(meeting), format.time(meeting))}</p>}
        </div>
        <p className={own.hint}>{w.sun}</p>
        <DayArc />
      </section>

      {(i.greeting || i.voice) && (
        <section className={own.greeting}>
          {agent?.portrait && <Photo picture={agent.portrait} sizes="(min-width: 60rem) 24vw, 45vw" alt="" />}
          <blockquote>
            {i.greeting && <p>{i.greeting}</p>}
            {i.voice && <VoicePlayer src={file(i.voice.file)} seconds={i.voice.seconds} label={t.room.listen} length={t.room.seconds} />}
            <footer>
              {w.from}
              {/* Without a quote anyone has agreed to, the reviews are where they were written. */}
              {has("reviews") && !quotes.length && (
                <>
                  <br />
                  <a href={BOOLI_PROFILE} target="_blank" rel="noopener noreferrer">
                    {w.booli}
                  </a>
                </>
              )}
            </footer>
          </blockquote>
        </section>
      )}

      {has("place") && near && <Place intake={i} near={near} />}

      {has("light") && i.position && (
        <section className={own.light} data-light="night">
          <h2>{w.light}</h2>
          <p className="lead">{w.lightText}</p>
          <SunPath position={i.position} now={now} />
        </section>
      )}

      {(facts.length > 0 || i.plan) && (
        <section className={own.plan}>
          <h2>{w.plan}</h2>
          {i.plan && (
            // eslint-disable-next-line @next/next/no-img-element -- one person's own file, behind their session
            <img src={file(i.plan.file)} width={i.plan.width} height={i.plan.height} alt={w.planAlt(i.address)} loading="lazy" />
          )}
          {facts.length > 0 && (
            <dl>
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      )}

      {i.ideas.length > 0 && (
        <section className={own.ideas}>
          <h2>{w.ideas}</h2>
          <ul>
            {i.ideas.map((idea, n) => (
              <li key={idea.id}>
                <figure>
                  <div>{idea.shown ? <Shown picture={idea.shown.picture} /> : idea.own && <img src={file(idea.own.file)} width={idea.own.width} height={idea.own.height} alt={idea.words || w.idea(n + 1)} loading="lazy" />}</div>
                  <figcaption>
                    {idea.words && <p>{idea.words}</p>}
                    {idea.shown && (
                      <p className="soft" lang={locale}>
                        {w.shownAt(idea.shown.address)}
                      </p>
                    )}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>
      )}

      {has("buyers") && i.buyers !== undefined && (
        <section className={own.buyers} data-light="night">
          <h2 className="sr">{all.queue.title}</h2>
          <p>{i.buyers ? all.queue.count(format.number(i.buyers), i.buyers === 1) : all.queue.none}</p>
          <p className="soft">{all.queue.how}</p>
        </section>
      )}

      {i.steps.length > 0 && (
        <section className={own.way}>
          <h2>{w.way}</h2>
          <ol>
            {i.steps.map((s, n) => (
              <li key={n}>
                <span>{s.what}</span>
                {s.when && <span className="soft">{s.when}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {quotes.length > 0 && (
        <section className={own.reviews}>
          <h2>{w.reviews}</h2>
          {quotes.map((q) => (
            <figure key={q.id}>
              <blockquote>{q.text}</blockquote>
              <figcaption className="soft">{q.author}</figcaption>
            </figure>
          ))}
          <p>
            <a href={BOOLI_PROFILE} className="quiet" target="_blank" rel="noopener noreferrer">
              {w.booli}
            </a>
          </p>
        </section>
      )}

      {example && (
        <section className={own.example}>
          <h2>{w.example}</h2>
          <Link href={routes.home(example.slug)}>
            <Photo picture={example.hero} sizes="100vw" focus={example.heroFocus} alt="" />
            <Altered picture={example.hero} />
            <span>{w.exampleGo(example.address)}</span>
          </Link>
        </section>
      )}
      {children}
    </>
  );
}

const Shown = ({ picture }: { picture: Picture }) => (
  <>
    <Photo picture={picture} sizes="(min-width: 60rem) 66vw, 100vw" />
    <Altered picture={picture} />
  </>
);

function Place({ intake: i, near }: { intake: Intake; near: NearPlaces }) {
  const { format, locale, routes, say } = useClientWords();
  const all = sellingTexts(locale);
  const w = all.presentation;
  const km = (n: number) => all.nearest.km(format.decimal(Math.max(0.1, n)));
  const list = (title: string, places: { name: string; km: number }[]) =>
    places.length > 0 && (
      <div>
        <h3>{title}</h3>
        <ul lang="sv">
          {places.map((p) => (
            <li key={p.name}>
              <span>{p.name}</span>
              <span>{km(p.km)}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <section className={own.place}>
      <h2>{w.place}</h2>
      <div className={own.nearest}>
        {list(all.nearest.stations, near.stations)}
        {list(all.nearest.schools, near.schools)}
      </div>
      <p className="soft">
        {all.nearest.note}
        {i.area && (
          <>
            {" "}
            <Link href={routes.area(i.area)}>{w.area(say.agentPage.areaNames[i.area])}</Link>
          </>
        )}
      </p>
    </section>
  );
}
