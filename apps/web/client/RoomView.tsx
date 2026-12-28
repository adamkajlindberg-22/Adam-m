"use client";
import Link from "next/link";
import { useState } from "react";
import { newTip, saleTodos, type Cards, type HomeSummary, type Visit } from "@ljuset/domain";
import { firstName } from "@ljuset/i18n/client";
import { sellingTexts } from "@ljuset/i18n/selling";
import { Altered } from "@/components/Altered";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Morph } from "@/components/Morph";
import { Photo } from "@/components/Photo";
import { useAwake } from "@/lib/hooks";
import { routes as base } from "@/lib/routes";
import { Questions } from "./Questions";
import { useMe } from "./me";
import { VoicePlayer } from "./Voice";
import { Wishes } from "./Wishes";
import { useClientWords } from "./words";
import { chosenSale } from "./selling/picked";
import css from "./Client.module.css";
import own from "./selling/Selling.module.css";

/** One client's own room: what Adam has chosen, what he says about it, and everything the client has going with him. */
export function RoomView({ portal, now }: { portal: Cards; now: string }) {
  const { t, routes, locale } = useClientWords();
  const { person, circle, gateway } = useMe();
  const { room: w } = sellingTexts(locale);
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
  // Someone who only sells, or has been given a presentation, is not looking for a home.
  const looks = person.roles.some((r) => r === "member" || r === "viewing");
  const presented = circle.intakes.toSorted((a, b) => b.sentAt!.localeCompare(a.sentAt!))[0];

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

        {sells.map((h, i) => (
          <Sale key={h.id} home={h} first={i === 0} />
        ))}

        {presented && (
          <section className={css.part}>
            <h2>{w.presentation.title}</h2>
            <p className="lead">{w.presentation.text(presented.address)}</p>
            <p>
              <Link href={routes.presentation} className="action">
                {w.presentation.open}
              </Link>
            </p>
          </section>
        )}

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
        {!shelf && looks && (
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

        {(looks || visits.length > 0) && (
          <section id="visningar" className={css.part}>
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
        )}

        {looks && <Wishes homes={portal.homes} />}

        <Questions homes={portal.homes} />

        {(circle.books.length > 0 || person.roles.some((r) => r !== "viewing")) && (
          <section className={css.part}>
            <h2>{w.book.title}</h2>
            <p>{circle.books.length ? circle.books.map((b) => b.address).join(", ") : w.book.text}</p>
            <p>
              <Link href={routes.book} className={css.second}>
                {circle.books.length ? w.book.open : w.book.start}
              </Link>
            </p>
          </section>
        )}

        <Tip />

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

/** On a phone the picture says which home it is. The full size is for the home's own page. */
const LIGHT = "(min-width: 60rem) 50vw, 80vw";

/** The seller's own home, and the way to everything about the sale. */
function Sale({ home: h, first }: { home: HomeSummary; first: boolean }) {
  const { say, t, routes, locale } = useClientWords();
  const { circle } = useMe();
  const { sale: w } = sellingTexts(locale).room;
  const choose = () => void (chosenSale.id = h.id);
  return (
    <section className={css.sale}>
      <article>
        <Link href={routes.sale} className={css.view} onClick={choose}>
          <Photo picture={h.hero} sizes={LIGHT} focus={h.heroFocus} priority={first} alt="" />
          <span className="sr">{w.open}</span>
        </Link>
        <Altered picture={h.hero} place="above" />
        <div className={css.saleWords}>
          <h2>{w.title}</h2>
          <p>
            <span lang="sv">{h.address}</span>
            <br />
            <span className="soft">
              {t.room.sell.status}: {(h.early !== undefined ? say.home.early.own : say.status[h.status]).toLowerCase()}
            </span>
          </p>
          <p className="lead">{w.waits(saleTodos(circle, h.id).length)}</p>
          <p>
            <Link href={routes.sale} className="action" onClick={choose}>
              {w.open}
            </Link>
          </p>
        </div>
      </article>
    </section>
  );
}

/** A link to pass on. It is made the first time it is asked for, so nobody has one without having wanted it. */
function Tip() {
  const { locale } = useClientWords();
  const { person, send, gateway, busy } = useMe();
  const { tip: w } = sellingTexts(locale).room;
  const [copied, setCopied] = useState(false);
  const awake = useAwake();
  const url = awake && person?.tip && gateway.tipUrl(person.tip, locale);
  async function share() {
    const code = person!.tip ?? newTip();
    if (!person!.tip && !(await send({ do: "tip", code }))) return;
    const address = gateway.tipUrl(code, locale);
    // The link viewer has no share sheet of its own to offer.
    if (typeof navigator.share === "function" && !process.env.NEXT_PUBLIC_PREVIEW) await navigator.share({ text: w.message(address) }).catch(() => {});
    else await navigator.clipboard.writeText(address).then(() => setCopied(true), () => {});
  }
  return (
    <section className={css.part}>
      <h2>{w.title}</h2>
      <p>{w.text}</p>
      {url && <p className={own.url}>{url}</p>}
      <p className={css.acts}>
        <button type="button" className={css.second} disabled={busy} onClick={() => void share()}>
          {w.share}
        </button>
        <span role="status" className="soft">
          {copied ? w.copied : ""}
        </span>
      </p>
    </section>
  );
}
