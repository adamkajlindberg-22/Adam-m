"use client";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { lastAnswer, lastConsent, lastRequest, lastTextAnswer, saleStory, saleTodos, summarize, type AgentView, type Home, type Moment, type SaleNumbers, type SaleStep } from "@ljuset/domain";
import { sellingTexts } from "@ljuset/i18n/selling";
import { Altered } from "@/components/Altered";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Photo } from "@/components/Photo";
import { useTick } from "@/lib/hooks";
import { routes as base } from "@/lib/routes";
import { Questions } from "../Questions";
import { SellerPictures } from "../SellerPictures";
import { useMe } from "../me";
import { useClientWords } from "../words";
import { PreviewConsent } from "./PreviewConsent";
import { SellerText } from "./SellerText";
import { chosenSale } from "./picked";
import css from "../Client.module.css";
import own from "./Selling.module.css";

export const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`);

/** To what waits for an answer further down, for the eye and for a screen reader. */
function goTo(kind: string) {
  const there = document.getElementById(`vantar-${kind}`);
  there?.scrollIntoView();
  there?.focus({ preventScroll: true });
}

/** The seller's control room: what waits for them, what has happened, and how large the interest is. */
export function SaleView({ homes, agent, syncedAt, now }: { homes: Home[]; agent?: AgentView; syncedAt?: string; now: string }) {
  const { t, say, format, locale, routes } = useClientWords();
  const { person, circle } = useMe();
  const { sale: w } = sellingTexts(locale);
  // The home chosen in the room, or else the one where most is waiting.
  const [picked, setPicked] = useState(() => chosenSale.id ?? homes.toSorted((a, b) => saleTodos(circle, b.id).length - saleTodos(circle, a.id).length)[0]?.id);
  const home = homes.find((h) => h.id === picked) ?? homes[0];
  if (!person || !home) return null;
  const id = home.id;
  const todos = saleTodos(circle, id);
  const waits = (kind: string) => todos.some((x) => x.kind === kind);
  const asked = (["pictures", "text", "consent"] as const).filter(waits);
  const { ahead, past } = saleStory(circle, id, home.viewings, now);
  const numbers = circle.sales.find((s) => s.id === id);
  const pictures = lastRequest(circle, id);
  const words = circle.textRequests.some((r) => r.listingId === id && lastTextAnswer(circle, r.id));
  const answers = [
    pictures && lastAnswer(circle, pictures.id) && <SellerPictures key={`p-${pictures.id}`} listingId={id} person={person} />,
    words && !waits("text") && <SellerText key="t" listingId={id} person={person} />,
    lastConsent(circle, id) && <PreviewConsent key="c" listingId={id} person={person} now={now} />,
  ].filter(Boolean);
  return (
    <>
      <Header here={base.sale} />
      <main id="innehall" className={css.room}>
        <div className={own.top}>
          <div className={own.topWords}>
            <h1>{w.title}</h1>
            {homes.length > 1 ? (
              <Pick homes={homes} value={id} onPick={setPicked} />
            ) : (
              <p className="lead" lang="sv">
                {home.address}
              </p>
            )}
            <p>
              <span className="soft">{w.status}</span>
              <br />
              {home.early !== undefined ? say.home.early.own : say.status[home.status]}
            </p>
            <p>
              <Link href={routes.home(home.slug)} className="quiet">
                {w.page}
              </Link>
            </p>
          </div>
          <Link href={routes.home(home.slug)} className={own.topPicture}>
            <Photo picture={home.hero} sizes="(min-width: 60rem) 50vw, 80vw" focus={home.heroFocus} priority alt="" />
            <Altered picture={home.hero} />
            <span className="sr">{t.room.see(home.address)}</span>
          </Link>
        </div>

        <section className={css.part}>
          <h2>{w.todo}</h2>
          {!todos.length && <p className="lead">{w.nothing}</p>}
          {todos.length > 0 && (
            <div className={own.todos}>
              {asked.length > 0 && (
                <ul className={own.asked}>
                  {asked.map((k) => (
                    <li key={k}>
                      <button type="button" onClick={() => goTo(k)}>
                        {w.waits[k]}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {waits("step") && (
                <ul className={own.ticks}>
                  {todos.map((x) => x.kind === "step" && <Tick key={x.step.id} step={x.step} />)}
                </ul>
              )}
            </div>
          )}
        </section>
        {waits("pictures") && pictures && (
          <div id="vantar-pictures" tabIndex={-1} className={own.approve}>
            <SellerPictures key={pictures.id} listingId={id} person={person} />
          </div>
        )}
        {waits("text") && (
          <div id="vantar-text" tabIndex={-1} className={own.approve}>
            <SellerText key={todos.find((x) => x.kind === "text")!.request.id} listingId={id} person={person} />
          </div>
        )}
        {waits("consent") && (
          <div id="vantar-consent" tabIndex={-1} className={own.approve}>
            <PreviewConsent listingId={id} person={person} now={now} />
          </div>
        )}

        <Interest numbers={numbers} />

        <section className={css.part}>
          <h2>{w.timeline}</h2>
          <div className={own.story}>
            <h3>{w.ahead}</h3>
            {ahead.length ? (
              <ol className={own.moments}>
                {ahead.map((m, i) => (
                  <Line key={i} moment={m} ahead />
                ))}
              </ol>
            ) : (
              <p className="soft">{w.aheadNone}</p>
            )}
            <h3>{w.past}</h3>
            {past.length ? (
              <ol className={own.moments}>
                {past.map((m, i) => (
                  <Line key={i} moment={m} />
                ))}
              </ol>
            ) : (
              <p className="soft">{w.pastNone}</p>
            )}
            <p className="soft">{w.bids}</p>
          </div>
        </section>

        {answers.length > 0 && (
          <section className={own.approve} aria-labelledby="svar">
            <h2 id="svar">{w.approvals}</h2>
            {answers}
          </section>
        )}

        <section className={css.part}>
          <h2>{w.documents}</h2>
          {home.documents.length ? (
            <ul className={css.lines}>
              {home.documents.map((d) => (
                <li key={d.id}>
                  <p>
                    <a href={d.url} target="_blank" rel="noopener noreferrer">
                      {d.name}
                    </a>
                  </p>
                  {d.changedAt && <span className="soft">{format.date(new Date(d.changedAt))}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="soft">{w.documentsNone}</p>
          )}
        </section>

        <Questions key={id} homes={[summarize(home)]} about={id} title={w.ask} />
      </main>
      <Footer agent={agent} syncedAt={syncedAt} />
    </>
  );
}

function Pick({ homes, value, onPick }: { homes: Home[]; value: string; onPick: (id: string) => void }) {
  const { t } = useClientWords();
  const id = useId();
  return (
    <div className={css.field}>
      <label htmlFor={id}>{t.room.about}</label>
      <select id={id} value={value} onChange={(e) => onPick(e.target.value)}>
        {homes.map((h) => (
          <option key={h.id} value={h.id}>
            {h.address}
          </option>
        ))}
      </select>
    </div>
  );
}

function Tick({ step }: { step: SaleStep }) {
  const { format, locale } = useClientWords();
  const { send } = useMe();
  const { sale: w } = sellingTexts(locale);
  const [on, put] = useTick(!!step.doneAt, (done) => send({ do: "step", id: step.id, done }));
  return (
    <li>
      <label className={css.check}>
        <input type="checkbox" checked={on} onChange={(e) => put(e.target.checked)} />
        <span>
          {step.what}
          {step.on && <small>{w.by(format.date(noon(step.on)))}</small>}
        </span>
      </label>
    </li>
  );
}

/** Every number is a sentence, so that nobody has to guess what it counts. */
export function Interest({ numbers: n }: { numbers?: SaleNumbers }) {
  const { format, locale } = useClientWords();
  const { sale: w, queue } = sellingTexts(locale);
  if (!n) return null;
  // A row of zeros says nothing. What there is to count is shown, and an empty queue is told in words.
  const all: [number, string][] = [
    [n.buyers, w.buyers(n.buyers)],
    ...(n.views ? [[n.views.all, w.views(n.views.all, format.number(n.views.week))] as [number, string]] : []),
    [n.saved, w.saved(n.saved)],
    [n.questions, w.questions(n.questions)],
  ];
  const lines = all.filter(([count]) => count);
  return (
    <section className={own.interest} data-light="night" aria-labelledby="intresset">
      <h2 id="intresset">{w.interest}</h2>
      {lines.length > 0 ? (
        <ul>
          {lines.map(([count, text]) => (
            <li key={text}>
              <strong>{format.number(count)}</strong> <span>{text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="lead">{w.interestNone}</p>
      )}
      {!n.buyers && <p>{queue.none}</p>}
      <p className="soft">
        {w.interestText} {queue.how}
      </p>
    </section>
  );
}

/** One thing that has happened or will happen, with the day it did. */
function Line({ moment: m, ahead }: { moment: Moment; ahead?: boolean }) {
  const { t, format, locale } = useClientWords();
  const { send, busy } = useMe();
  const { sale: w } = sellingTexts(locale);
  const day = m.at && (m.at.length === 10 ? noon(m.at) : new Date(m.at));
  const row = (title: ReactNode, more?: ReactNode) => (
    <li>
      {day ? <time dateTime={m.at}>{format.dayOfYear(day)}</time> : <span />}
      <div>
        <p>{title}</p>
        {more}
      </div>
    </li>
  );
  switch (m.kind) {
    case "step":
      return row(
        m.step.what,
        <p className="soft">
          {m.step.who === "seller" ? w.yours : w.adams}
          {!ahead && m.step.who === "seller" && (
            <>
              {" "}
              <button type="button" className={css.small} disabled={busy} onClick={() => void send({ do: "step", id: m.step.id, done: false })}>
                {w.undo}
                <span className="sr">: {m.step.what}</span>
              </button>
            </>
          )}
        </p>,
      );
    case "viewing": {
      const n = m.numbers;
      if (ahead) return row(`${w.viewing}, ${format.time(new Date(m.at))}`, n && n.signed > 0 && <p className="soft">{w.signed(n.signed)}</p>);
      const said = n ? ([["yes", n.yes], ["maybe", n.maybe], ["no", n.no]] as const).flatMap(([k, count]) => (count ? [w.said[k](count)] : [])) : [];
      return row(w.viewing, n && <p className="soft">{[w.signed(n.signed), w.came(n.came), ...said].join(", ")}</p>);
    }
    case "pictures":
    case "text":
      return row(w.moments[m.kind][m.answer.says]);
    case "consent":
      return row(w.moments.consent[m.consent.says]);
    case "preview":
      return row(w.moments.preview);
    case "update":
      return row(
        w.adamSays,
        <div className={css.says}>
          <p>{m.update.text}</p>
          {m.update.day && <p className="soft">{`${t.room.about}: ${w.viewing.toLowerCase()} ${format.dayOfYear(noon(m.update.day))}`}</p>}
        </div>,
      );
  }
}
