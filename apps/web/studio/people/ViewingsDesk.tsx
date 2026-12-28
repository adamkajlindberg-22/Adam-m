"use client";
import { records, sessionOf } from "@ljuset/domain";
import { useStudio, useStudioWords } from "../context";
import { isoToDay } from "./Client";
import { Choice, useHomes, WaitForYes } from "./common";
import css from "../Studio.module.css";

/** Every viewing, home by home and day by day: those that are planned, and those someone has been to. */
export function ViewingsDesk() {
  const { library, circle, href, may } = useStudio();
  const { p, format } = useStudioWords();
  const homes = useHomes();
  const words = p.viewings;
  const today = isoToDay(new Date().toISOString());
  const all = new Map<string, { listingId: string; day: string; start?: string; end?: string }>();
  for (const r of records(library)) {
    if (r.state !== "open" && r.state !== "draft") continue;
    const id = r.stored.listing.id;
    for (const v of r.home.viewings) if (v.start && isoToDay(v.start) >= today) all.set(`${id}.${isoToDay(v.start)}`, { listingId: id, day: isoToDay(v.start), start: v.start, end: v.end });
  }
  const visits = circle.visits.filter((v) => !v.cancelledAt);
  for (const v of visits) {
    const key = sessionOf(v);
    if (!all.has(key)) all.set(key, { listingId: v.listingId, day: key.split(".")[1]!, start: v.start });
  }
  const list = [...all.entries()].sort(([, a], [, b]) => (a.start ?? a.day).localeCompare(b.start ?? b.day));
  const groups = [
    [words.ahead, list.filter(([, s]) => s.day >= today)],
    [words.past, list.filter(([, s]) => s.day < today).reverse()],
  ] as const;
  if (!may("viewings")) return null;
  return (
    <>
      <h1 tabIndex={-1}>{words.title}</h1>
      <WaitForYes />
      {!list.length && <p className="lead">{words.none}</p>}
      {groups.map(
        ([title, sessions]) =>
          sessions.length > 0 && (
            <section key={title} className={css.people}>
              <h2>{title}</h2>
              <ul>
                {sessions.map(([key, s]) => {
                  const mine = visits.filter((v) => sessionOf(v) === key);
                  const here = mine.filter((v) => v.checkedInAt).length;
                  return (
                    <li key={key}>
                      <a href={href(`visning-${key}`)}>
                        <strong>{homes.address(s.listingId)}</strong>
                        <span className="soft">
                          {format.day(new Date(s.start ?? `${s.day}T12:00:00Z`))}
                          {s.start && ` ${format.time(new Date(s.start))}`}
                          {s.start && s.end && `–${format.time(new Date(s.end))}`}
                        </span>
                        <span className="soft">{here ? words.here(here) : words.signed(mine.length)}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ),
      )}
      {homes.all.length > 0 && (
        <section className={css.people}>
          <Choice label={words.other} value="" options={[["", p.card.choose], ...homes.all.map((r) => [r.stored.listing.id, r.home.address] as const)]} onChange={(id) => id && (location.hash = href(`visning-${id}.${today}`))} />
          <p className="soft">{words.otherText}</p>
        </section>
      )}
    </>
  );
}
