"use client";
import { dayOf, records, upcomingViewings, type HomeRecord } from "@ljuset/domain";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "./context";
import { Thumb } from "./Thumb";
import css from "./Start.module.css";
import studio from "./Studio.module.css";

/** What Adam most often comes to begin. */
export function QuickStart() {
  const { href, may } = useStudio();
  const { t } = useStudioWords();
  const list = [...(may("homes") ? [["ny", t.homes.add]] : []), ...(may("clients") ? [["bjud-in", t.start.invite], ["intag-nytt", t.start.intake]] : [])] as [string, string][];
  if (!list.length) return null;
  return (
    <nav className={studio.choices} aria-label={t.start.quick}>
      {list.map(([to, name]) => (
        <a key={to} href={href(to)} className={studio.second}>
          {name}
        </a>
      ))}
    </nav>
  );
}

/** The next viewings after today, whichever home they are of. */
export function useAhead(most: number) {
  const { library } = useStudio();
  const now = new Date();
  const today = dayOf(now.toISOString());
  return records(library)
    .filter((r) => r.state === "open" || r.state === "draft")
    .flatMap((r) => upcomingViewings(r.home, now).map((v) => ({ start: v.start, day: dayOf(v.start), id: r.home.id, address: r.home.address })))
    .filter((v) => v.day > today)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, most);
}

/** Every home that is out or being made, with its tools one press away. */
export function HomesAtHand() {
  const { library, href } = useStudio();
  const { t, locale } = useStudioWords();
  const { head: tools } = workshopTexts(locale);
  const all = records(library)
    .filter((r) => r.state === "open" || r.state === "draft")
    .sort((a, b) => Number(b.state === "open") - Number(a.state === "open") || a.home.address.localeCompare(b.home.address, "sv"));
  if (!all.length) return null;
  return (
    <section className={css.homes}>
      <h2>{t.start.homes}</h2>
      <ul>
        {all.map((r) => (
          <li key={r.home.id}>
            <a href={href(`hem-${r.home.id}`)} className={css.home}>
              <Thumb id={r.home.hero} sizes="(min-width: 60rem) 11rem, 6.5rem" />
              <span>
                <strong>{r.home.address}</strong>
                <Now record={r} />
              </span>
            </a>
            <nav aria-label={`${tools.tools} ${r.home.address}`}>
              {(["pictures", "text", "regi", "film", "inlagg"] as const).map((x) => (
                <a key={x} href={href(x === "pictures" ? `hem-${r.home.id}.pictures` : `${x}-${r.home.id}`)}>
                  {tools[x]}
                </a>
              ))}
            </nav>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Now({ record: { home, state } }: { record: HomeRecord }) {
  const { t, say, format } = useStudioWords();
  const [next] = upcomingViewings(home, new Date());
  return (
    <>
      <span>
        {state === "draft" ? t.homes.states.draft : say.status[home.status]}
        {home.price ? `, ${format.money(home.price)}` : ""}
      </span>
      <span className="soft">{next ? t.start.viewing(format.day(new Date(next.start)), format.time(new Date(next.start))) : t.start.noViewing}</span>
    </>
  );
}
