import { format, sv } from "@ljuset/i18n";
import { Area } from "@/components/Area";
import { Photo } from "@/components/Photo";
import type { EntranceView, HomeSummary } from "@ljuset/domain";
import css from "./Rooms.module.css";

/** Three rooms of one home. The near picture moves faster than the far one, and the words come last. */
export function Rooms({ rooms, home: h }: { rooms: EntranceView["rooms"]; home: HomeSummary }) {
  const facts = {
    price: h.price && [sv.facts.price, format.money(h.price), h.monthlyFee && `${sv.facts.fee} ${format.perMonth(h.monthlyFee)}`],
    size: h.livingArea && [sv.facts.area, <Area key="a" value={h.livingArea} />, h.roomCount && sv.facts.roomCount(format.decimal(h.roomCount))],
    place: [sv.home.sections.place, h.area ?? h.city, h.floor && `${sv.facts.floor} ${sv.facts.floorOf(h.floor, h.floors)}`],
  } as const;
  return (
    <div className={css.rooms}>
      {rooms.map((r) => (
        <section key={r.back.id} className={css.room} aria-label={r.back.alt}>
          <figure className={css.back}>
            <Photo picture={r.back} sizes="(min-width: 64rem) 80vw, 100vw" />
          </figure>
          <figure className={css.front}>
            <Photo picture={r.front} sizes="(min-width: 64rem) 30vw, 56vw" />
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
