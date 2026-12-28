"use client";
import { goalsOf, isOwner, letterHomes, morningLetter } from "@ljuset/domain";
import { isQuietDay, whyWords } from "@/lib/letter";
import { useStudio, useStudioWords } from "../context";
import { useAhead } from "../Start";
import { Tick, useHomes } from "../people/common";
import css from "../Studio.module.css";
import own from "./Mandates.module.css";

const noon = (day: string) => new Date(`${day}T12:00:00Z`);
export function useLetter() {
  const { circle, library } = useStudio();
  return morningLetter(circle, letterHomes(library), new Date().toISOString());
}

/** The day at the top of what there is to do: only what has a time, what comes next, and the way to the whole letter. */
export function TodayBand() {
  const { href } = useStudio();
  const { t, m, format } = useStudioWords();
  const { address } = useHomes();
  const w = m.letter;
  const l = useLetter();
  const ahead = useAhead(3);
  const at = (iso: string) => format.time(new Date(iso));
  return (
    <section className={own.band}>
      <h2>{w.band}</h2>
      {l.viewings.length + l.meetings.length === 0 && <p>{t.start.today}</p>}
      {l.viewings.length + l.meetings.length > 0 && (
        <ul>
          {l.viewings.map((v) => (
            <li key={v.start + v.listingId}>
              <a href={href(`visning-${v.listingId}.${l.day}`)}>{w.viewing(at(v.start), address(v.listingId))}</a>
            </li>
          ))}
          {l.meetings.map((x) => (
            <li key={x.intake.id}>
              <a href={href(`intag-${x.intake.id}`)}>{w.meeting(at(x.intake.meeting!), x.person.name, x.intake.address)}</a>
            </li>
          ))}
        </ul>
      )}
      {ahead.length > 0 && (
        <>
          <h3>{t.start.ahead}</h3>
          <ul>
            {ahead.map((v) => (
              <li key={v.start + v.id}>
                <a href={href(`visning-${v.id}.${v.day}`)}>{t.start.at(format.day(new Date(v.start)), at(v.start), v.address)}</a>
              </li>
            ))}
          </ul>
        </>
      )}
      <p>
        <a href={href("morgon")} className="quiet">
          {w.open}
        </a>
      </p>
    </section>
  );
}

export function MorningLetter() {
  const { href, circle, act, busy, me } = useStudio();
  const { p, m, format, locale } = useStudioWords();
  const { address } = useHomes();
  const w = m.letter;
  const l = useLetter();
  const at = (iso: string) => format.time(new Date(iso));
  return (
    <>
      <h1 tabIndex={-1}>{w.title}</h1>
      <p className="lead">{w.greeting(format.day(noon(l.day)))}</p>
      {isQuietDay(l) && <p>{w.empty}</p>}
      {l.viewings.length > 0 && (
        <section className={css.people}>
          <h2>{w.viewings}</h2>
          <ul className={css.lines}>
            {l.viewings.map((v) => (
              <li key={v.start + v.listingId}>
                <a href={href(`visning-${v.listingId}.${l.day}`)}>{w.viewing(at(v.start), address(v.listingId))}</a>
                <span className="soft">{w.signed(v.signed)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {l.meetings.length > 0 && (
        <section className={css.people}>
          <h2>{w.meetings}</h2>
          <ul className={css.lines}>
            {l.meetings.map((x) => (
              <li key={x.intake.id}>
                <a href={href(`intag-${x.intake.id}`)}>{w.meeting(at(x.intake.meeting!), x.person.name, x.intake.address)}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {l.contact.length > 0 && (
        <section className={css.people}>
          <h2>{w.contact}</h2>
          <ul className={css.lines}>
            {l.contact.map(({ person, why }) => (
              <li key={person.id}>
                <div className={css.stackTight}>
                  <a href={href(`kund-${person.id}`)}>
                    <strong>{person.name}</strong>
                  </a>
                  <p>{why.map((x) => whyWords(x, locale, address)).join(". ")}.</p>
                </div>
                {person.phone && <a href={`tel:${person.phone.replace(/[^\d+]/g, "")}`}>{person.phone}</a>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {l.applications.length > 0 && (
        <section className={css.people}>
          <h2>{w.applications}</h2>
          <ul className={css.lines}>
            {l.applications.map((a) => (
              <li key={a.id}>
                <a href={href("")}>
                  {a.name}. {p.desk.application[a.kind]}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {l.questions.length > 0 && (
        <section className={css.people}>
          <h2>{w.questions}</h2>
          <ul className={css.lines}>
            {l.questions.map(({ question: q, person }) => (
              <li key={q.id}>
                <div className={css.stackTight}>
                  <a href={href(`kund-${person.id}`)}>
                    <strong>{person.name}</strong>
                  </a>
                  <p>{q.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {isOwner(me) && (
        <section className={css.people}>
          <Tick label={w.mail} small={w.mailText} on={!!circle.rules.morning} onChange={(on) => act({ do: "rules", rules: rulesWith(circle.rules, on) })} />
        </section>
      )}
    </>
  );
}
const rulesWith = ({ morning: _m, ...rules }: ReturnType<typeof useStudio>["circle"]["rules"], on: boolean) => ({ ...rules, ...(on ? { morning: true as const } : {}) });

/** What the portal has given. Counted, never estimated. */
export function GoalsView() {
  const { circle } = useStudio();
  const { m, format, locale } = useStudioWords();
  const w = m.goals;
  const g = goalsOf(circle, new Date().toISOString());
  const month = (name: string) => new Date(`${name}-15T12:00:00Z`).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "short", year: "numeric" });
  const facts: { title: string; text: string; value: string }[] = [
    { ...w.minutes, value: g.minutes === undefined ? w.minutes.none : w.minutes.n(format.number(Math.max(1, Math.round(g.minutes)))) },
    { ...w.books, value: format.number(g.books) },
    { ...w.joined, value: w.joined.of(format.number(g.joined), format.number(g.guests)) },
    { ...w.tips, value: format.number(g.tips) },
  ];
  return (
    <>
      <h1 tabIndex={-1}>{w.title}</h1>
      <p className="lead">{w.text}</p>
      <table className={own.goals}>
        <thead>
          <tr>
            {[w.month, w.valuations, w.intakes, w.sent].map((x) => (
              <th key={x} scope="col">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {g.months.map((x) => (
            <tr key={x.month}>
              <th scope="row">{month(x.month)}</th>
              <td>{format.number(x.valuations)}</td>
              <td>{format.number(x.intakes)}</td>
              <td>{format.number(x.sent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="soft">{w.calendar}</p>
      <dl className={own.counts}>
        {facts.map((f) => (
          <div key={f.title}>
            <dt>{f.title}</dt>
            <dd>
              <strong>{f.value}</strong>
              <span className="soft">{f.text}</span>
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
