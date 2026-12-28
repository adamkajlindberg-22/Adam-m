"use client";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { lastConsent, lastRequest, newId, previewIsOn, type Cards, type HomeSummary, type Person, type Visit } from "@ljuset/domain";
import { firstName } from "@ljuset/i18n/client";
import { Altered } from "@/components/Altered";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Morph } from "@/components/Morph";
import { Photo } from "@/components/Photo";
import { routes as base } from "@/lib/routes";
import { SellerPictures } from "./SellerPictures";
import { useMe } from "./me";
import { VoicePlayer } from "./Voice";
import { Wishes } from "./Wishes";
import { useClientWords } from "./words";
import css from "./Client.module.css";

/** One client's own room: what Adam has chosen, what he says about it, and everything the client has going with him. */
export function RoomView({ portal, now }: { portal: Cards; now: string }) {
  const { t, routes } = useClientWords();
  const { person, circle, gateway } = useMe();
  if (!person) return null;
  const room = circle.rooms[0];
  const homeOf = (id?: string) => portal.homes.find((h) => h.id === id);
  const chosen = (room?.homes ?? []).flatMap((r) => {
    const home = homeOf(r.id);
    return home ? [{ ...r, home }] : [];
  });
  const picked = new Set(chosen.map((c) => c.home.id));
  const sells = portal.homes.filter((h) => person.homes.some((x) => x.id === h.id && x.as === "seller"));
  const early = portal.homes.filter((h) => h.early && !picked.has(h.id) && !sells.includes(h));
  const visits = circle.visits.filter((v) => !v.cancelledAt && homeOf(v.listingId) && (v.checkedInAt || !v.start || v.start > now)).sort((a, b) => (b.start ?? b.createdAt).localeCompare(a.start ?? a.createdAt));
  const greeting = room?.greeting?.trim();
  const shelf = chosen.length + early.length > 0;

  return (
    <>
      <Header here={base.room} />
      <main id="innehall" className={css.room}>
        <div className={css.welcome}>
          <h1>{t.room.title(firstName(person.name))}</h1>
          {greeting ? (
            <blockquote>
              {portal.agent?.portrait && <Photo picture={portal.agent.portrait} sizes="6rem" alt="" priority />}
              <div>
                <p className="lead">{greeting}</p>
                <footer>{t.key.from}</footer>
              </div>
            </blockquote>
          ) : (
            <p className="lead">{t.room.welcome}</p>
          )}
        </div>

        {sells.map((h) => (
          <Sale key={h.id} home={h} person={person} now={now} />
        ))}

        {shelf && (
          <section className={css.chosen} aria-labelledby="utvalt">
            <h2 id="utvalt" className="sr">
              {t.room.chosen}
            </h2>
            {chosen.map(({ home, comment, voice }, i) => (
              <article key={home.id}>
                <Link href={routes.home(home.slug)} className={css.view}>
                  <Morph slug={home.slug}>
                    <Photo picture={home.hero} sizes="(min-width: 60rem) 66vw, 100vw" focus={home.heroFocus} priority={i === 0} alt="" />
                  </Morph>
                  <span className="sr">{t.room.see(home.address)}</span>
                </Link>
                <Altered picture={home.hero} place="above" />
                <Brief home={home} />
                {(comment || voice) && (
                  <div className={css.says}>
                    {comment && <p>{comment}</p>}
                    {voice && <VoicePlayer src={gateway.file(voice.file)} seconds={voice.seconds} label={t.room.listen} length={t.room.seconds} />}
                  </div>
                )}
              </article>
            ))}
            {early.map((home) => (
              <article key={home.id}>
                <Link href={routes.home(home.slug)} className={css.view}>
                  <Photo picture={home.hero} sizes="(min-width: 60rem) 66vw, 100vw" focus={home.heroFocus} alt="" />
                  <span className="sr">{t.room.see(home.address)}</span>
                </Link>
                <Altered picture={home.hero} place="above" />
                <Brief home={home} />
              </article>
            ))}
            <p>
              <Link href={routes.homes} className="quiet">
                {t.room.homes}
              </Link>
            </p>
          </section>
        )}
        {/* Someone who only sells is not looking for a home, so an empty shelf would say nothing. */}
        {!shelf && person.roles.some((r) => r !== "seller") && (
          <section className={css.part}>
            <h2>{t.room.chosen}</h2>
            <p className="lead">{t.room.chosenNone}</p>
            <p>
              <Link href={routes.homes} className="quiet">
                {t.room.homes}
              </Link>
            </p>
          </section>
        )}

        <section className={css.part}>
          <h2>{t.room.viewings}</h2>
          {visits.length ? (
            <ul className={css.lines}>
              {visits.map((v) => (
                <VisitLine key={v.id} visit={v} home={homeOf(v.listingId)!} />
              ))}
            </ul>
          ) : (
            <p className="soft">{t.room.viewingsNone}</p>
          )}
        </section>

        {person.roles.some((r) => r !== "seller") && <Wishes homes={portal.homes} />}

        <Questions homes={portal.homes} />

        <section className={css.part}>
          <h2>{t.room.account}</h2>
          <p>
            {person.name}
            <br />
            <span className="soft">{[person.email, person.phone].filter(Boolean).join(", ")}</span>
          </p>
          <p>
            <Link href={routes.account} className="quiet">
              {t.account.title}
            </Link>
          </p>
        </section>
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}

function Brief({ home: h }: { home: HomeSummary }) {
  const { say, format } = useClientWords();
  return (
    <div className={css.brief}>
      <h3 lang="sv">{h.address}</h3>
      <p className="soft">{[...new Set([h.area, h.municipality])].filter(Boolean).join(", ")}</p>
      <p>{[h.roomCount && say.facts.roomCount(format.decimal(h.roomCount)), h.livingArea && `${format.decimal(h.livingArea)} m²`, h.price && format.money(h.price)].filter(Boolean).join(", ")}</p>
      {h.early && <p className={css.early}>{say.home.early.title(format.date(new Date(h.early)))}</p>}
    </div>
  );
}

function VisitLine({ visit: v, home }: { visit: Visit; home: HomeSummary }) {
  const { t, format, routes } = useClientWords();
  const { circle, send, busy } = useMe();
  const diary = circle.diaries.find((d) => d.id === v.id);
  const feedback = circle.feedback.find((f) => f.id === v.id);
  const day = (iso: string) => `${format.day(new Date(iso))} ${format.time(new Date(iso))}`;
  return (
    <li>
      <div>
        <h3 lang="sv">{home.address}</h3>
        <p className="soft">{v.checkedInAt ? t.room.visited(format.date(new Date(v.checkedInAt))) : [t.room.upcoming, v.start && day(v.start)].filter(Boolean).join(", ")}</p>
        {diary?.notes && <p className={css.clip}>{diary.notes}</p>}
        {feedback && <p className="soft">{t.pass.interest[feedback.interest]}</p>}
      </div>
      <p className={css.acts}>
        <Link href={`${routes.home(home.slug)}#${v.checkedInAt ? "visningspass" : "visning"}`} className="quiet">
          {v.checkedInAt ? t.room.pass : t.room.see(home.address)}
        </Link>
        {!v.checkedInAt && (
          <button type="button" className={css.small} disabled={busy} onClick={() => send({ do: "cancel", visitId: v.id })}>
            {t.room.cancel}
            <span className="sr"> {home.address}</span>
          </button>
        )}
      </p>
    </li>
  );
}

function Questions({ homes }: { homes: HomeSummary[] }) {
  const { t, format, say } = useClientWords();
  const { circle, send, busy, error } = useMe();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [about, setAbout] = useState("");
  const [text, setText] = useState("");
  const asked = [...circle.questions].reverse();
  const home = (listing?: string) => homes.find((h) => h.id === listing)?.address;
  const date = (iso: string) => format.date(new Date(iso));
  return (
    <section className={css.part}>
      <h2>{t.room.ask}</h2>
      <form
        ref={form}
        className={css.ask}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return form.current?.querySelector("textarea")?.focus();
          if (await send({ do: "ask", id: newId(), kind: "question", text: text.trim(), ...(about ? { listingId: about } : {}) })) setText("");
        }}
      >
        <div className={css.field}>
          <label htmlFor={`${id}-about`}>{t.room.about}</label>
          <select id={`${id}-about`} value={about} onChange={(e) => setAbout(e.target.value)}>
            <option value="">{t.room.aboutNone}</option>
            {homes.map((h) => (
              <option key={h.id} value={h.id}>
                {h.address}
              </option>
            ))}
          </select>
        </div>
        <div className={css.field}>
          <label htmlFor={id}>{t.room.askLabel}</label>
          <textarea id={id} rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <button type="submit" className="action" disabled={busy}>
          {t.room.askSend}
        </button>
        {error && (
          <p className={css.error} role="alert">
            {error === "wait" ? say.form.wait : say.form.failed}
          </p>
        )}
      </form>
      {asked.length > 0 && (
        <ul className={css.talk} aria-live="polite">
          {asked.map((q) => (
            <li key={q.id}>
              <p className="soft">
                {t.room.asked(date(q.at))}
                {home(q.listingId) && `, ${home(q.listingId)}`}
              </p>
              <p className={css.quote}>{q.text}</p>
              {q.answer ? (
                <div className={css.says}>
                  <p>{q.answer}</p>
                  <p className="soft">{t.room.answered(date(q.answeredAt!))}</p>
                </div>
              ) : (
                <p className="soft">{t.room.waiting}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** What the seller says yes to. A new wording gets a new version, and the old answers keep the words they were given to. */
export const CONSENT_VERSION = "2026-12-28";

function Sale({ home: h, person, now }: { home: HomeSummary; person: Person; now: string }) {
  const { t, format, say, routes, locale } = useClientWords();
  const { circle, send, busy, error } = useMe();
  const id = useId();
  const words = t.room.sell;
  const last = lastConsent(circle, h.id);
  const [changing, setChanging] = useState(false);
  const [name, setName] = useState("");
  const [missing, setMissing] = useState(false);
  const days = circle.rules.preview?.days;
  const running = circle.previews.find((p) => p.listingId === h.id && previewIsOn(p, now));
  async function answer(says: "yes" | "no") {
    if (!name.trim()) return setMissing(true);
    if (await send({ do: "consent", id: newId(), listingId: h.id, says, name: name.trim(), text: words.terms(days!), version: `${CONSENT_VERSION} ${locale}` })) setChanging(false);
  }
  return (
    <section className={css.sale}>
      <h2>{words.title}</h2>
      <article>
        <Link href={routes.home(h.slug)} className={css.view}>
          <Photo picture={h.hero} sizes="(min-width: 60rem) 50vw, 100vw" focus={h.heroFocus} priority alt="" />
          <span className="sr">{t.room.see(h.address)}</span>
        </Link>
        <Altered picture={h.hero} place="above" />
        <div className={css.saleWords}>
          <h3 lang="sv">{h.address}</h3>
          <p>
            <span className="soft">{words.status}</span>
            <br />
            {h.early !== undefined ? say.home.early.own : say.status[h.status]}
          </p>
          <p>
            <Link href={routes.home(h.slug)} className="quiet">
              {words.look}
            </Link>
          </p>
        </div>
      </article>
      <SellerPictures key={lastRequest(circle, h.id)?.id} listingId={h.id} person={person} />
      <div className={css.consent}>
        <h3>{words.consent}</h3>
        {running && <p>{words.running(format.date(new Date(running.until)))}</p>}
        {!days ? (
          <p className="soft">{words.off}</p>
        ) : last && !changing ? (
          <>
            <p>{(last.says === "yes" ? words.saidYes : words.saidNo)(format.date(new Date(last.at)))}</p>
            <button type="button" className={css.second} onClick={() => setChanging(true)}>
              {words.change}
            </button>
          </>
        ) : (
          <>
            <p>{words.explain}</p>
            <p className={css.terms}>{words.terms(days)}</p>
            <div className={css.field}>
              <label htmlFor={id}>{words.name}</label>
              <input id={id} autoComplete="name" value={name} placeholder={person.name} aria-invalid={missing} aria-describedby={missing ? `${id}-error` : undefined} onChange={(e) => (setName(e.target.value), setMissing(false))} />
              {missing && (
                <p id={`${id}-error`} className={css.error}>
                  {t.account.wrong.name}
                </p>
              )}
            </div>
            <p className={css.acts}>
              <button type="button" className={css.second} disabled={busy} onClick={() => answer("yes")}>
                {words.yes}
              </button>
              <button type="button" className={css.second} disabled={busy} onClick={() => answer("no")}>
                {words.no}
              </button>
            </p>
            {error && (
              <p className={css.error} role="alert">
                {say.form.failed}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
