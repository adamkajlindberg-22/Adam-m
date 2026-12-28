"use client";
import { Area } from "@/components/Area";
import { Altered } from "@/components/Altered";
import { Photo } from "@/components/Photo";
import type { EntranceView, HomeSummary } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import css from "./Rooms.module.css";

/** Three rooms of one home. The near picture moves faster than the far one, and the words come last. */
export function Rooms({ rooms, home: h }: { rooms: EntranceView["rooms"]; home: HomeSummary }) {
  const { say, format } = useWords();
  const facts = {
    price: h.price && [say.facts.price, format.money(h.price), h.monthlyFee && `${say.facts.fee} ${format.perMonth(h.monthlyFee)}`],
    size: h.livingArea && [say.facts.area, <Area key="a" value={h.livingArea} />, h.roomCount && say.facts.roomCount(format.decimal(h.roomCount))],
    place: [say.home.sections.place, h.area ?? h.city, h.floor && `${say.facts.floor} ${say.facts.floorOf(h.floor, h.floors)}`],
  } as const;
  return (
    <div className={css.rooms}>
      {rooms.map((r) => (
        <section key={r.back.id} className={css.room} aria-label={r.back.alt}>
          <figure className={css.back}>
            <Photo picture={r.back} sizes="(min-width: 64rem) 80vw, 100vw" />
            <Altered picture={r.back} />
          </figure>
          <figure className={css.front}>
            <Photo picture={r.front} sizes="(min-width: 64rem) 30vw, 56vw" />
            <Altered picture={r.front} />
          </figure>
          <dl className={css.facts}>
            {r.facts.map((f) => {
              const fact = facts[f];
              if (!fact || !fact[1]) return null;
              return (
                <div key={f}>
                  <dt>{fact[0]}</dt>
                  <dd>{fact[1]}</dd>
                  {fact[2] && <dd className={css.more}>{fact[2]}</dd>}
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </div>
  );
}
