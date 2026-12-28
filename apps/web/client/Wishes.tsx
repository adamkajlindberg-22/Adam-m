"use client";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { fits, MOST_WISHES, newId, type HomeSummary, type Wish } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { AREA_IDS, AREAS, type AreaId } from "@/lib/areas";
import { useMe } from "./me";
import { useClientWords } from "./words";
import css from "./Client.module.css";

const NUMBERS = ["rooms", "livingArea", "price", "fee"] as const;
const EMPTY = { areas: [] as AreaId[], rooms: "", livingArea: "", price: "", fee: "", elevator: false, outdoor: false };
const digits = (s: string) => Number(s.replace(/\D/g, "").slice(0, 9)) || undefined;

/** What a client is looking for. They hear about a home that fits in the way they have chosen, and see what fits today. */
export function Wishes({ homes }: { homes: HomeSummary[] }) {
  const { locale, format, routes } = useClientWords();
  const t = knowledgeTexts(locale).wish;
  const { circle, send, busy } = useMe();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [told, setTold] = useState(EMPTY);
  const [saved, setSaved] = useState(false);
  const begin = useRef<HTMLButtonElement>(null);

  const says = (w: Wish) =>
    [
      w.areas.length ? w.areas.map((a) => AREAS[a].name).join(", ") : t.anywhere,
      w.rooms && t.says.rooms(format.decimal(w.rooms)),
      w.livingArea && t.says.area(format.number(w.livingArea)),
      w.price && t.says.price(format.money(w.price)),
      w.fee && t.says.fee(format.money(w.fee)),
      w.elevator && t.says.elevator,
      w.outdoor && t.says.outdoor,
    ]
      .filter(Boolean)
      .join(", ");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const numbers = Object.fromEntries(NUMBERS.flatMap((k) => (digits(told[k]) ? [[k, digits(told[k])]] : [])));
    const ok = await send({ do: "wish", wish: { id: newId(), areas: told.areas, ...numbers, ...(told.elevator ? { elevator: true } : {}), ...(told.outdoor ? { outdoor: true } : {}) } });
    if (!ok) return;
    setTold(EMPTY);
    setOpen(false);
    setSaved(true);
    begin.current?.focus();
  }
  return (
    <section className={css.part} id="bevakning">
      <h2>{t.title}</h2>
      <p>{t.text}</p>
      {circle.wishes.length > 0 ? (
        <ul className={css.lines}>
          {circle.wishes.map((w) => {
            const now = homes.filter((h) => fits({ ...h, roomCount: h.roomCount }, w));
            return (
              <li key={w.id}>
                <div>
                  <p>{says(w)}</p>
                  <p className="soft">
                    {t.fits(now.length)}{" "}
                    {now.slice(0, 4).map((h, i) => (
                      <span key={h.id}>
                        {i > 0 && ", "}
                        <Link href={routes.home(h.slug)} lang="sv">
                          {h.address}
                        </Link>
                      </span>
                    ))}
                  </p>
                </div>
                <button type="button" className={css.small} disabled={busy} onClick={() => send({ do: "drop-wish", id: w.id })}>
                  {t.remove}
                  <span className="sr"> {says(w)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        !open && <p className="soft">{t.none}</p>
      )}
      {open ? (
        <form className={css.wish} onSubmit={save}>
          <fieldset className={css.wheres}>
            <legend>{t.areas}</legend>
            {AREA_IDS.map((a) => (
              <label key={a}>
                <input type="checkbox" checked={told.areas.includes(a)} onChange={(e) => setTold({ ...told, areas: e.target.checked ? [...told.areas, a] : told.areas.filter((x) => x !== a) })} />
                {AREAS[a].name}
              </label>
            ))}
          </fieldset>
          <div className={css.pair}>
            {NUMBERS.map((k) => (
              <div key={k} className={css.field}>
                <label htmlFor={`${id}-${k}`}>{t[k]}</label>
                <input id={`${id}-${k}`} inputMode="numeric" autoComplete="off" value={told[k]} onChange={(e) => setTold({ ...told, [k]: digits(e.target.value) ? format.number(digits(e.target.value)!) : "" })} />
              </div>
            ))}
          </div>
          <div className={css.wheres}>
            {(["elevator", "outdoor"] as const).map((k) => (
              <label key={k}>
                <input type="checkbox" checked={told[k]} onChange={(e) => setTold({ ...told, [k]: e.target.checked })} />
                {t[k]}
              </label>
            ))}
          </div>
          <p className={css.acts}>
            <button type="submit" className={css.second} disabled={busy}>
              {t.save}
            </button>
            <button type="button" className={css.small} onClick={() => setOpen(false)}>
              {t.cancel}
            </button>
          </p>
        </form>
      ) : (
        circle.wishes.length < MOST_WISHES && (
          <p className={css.acts}>
            <button ref={begin} type="button" className={css.second} onClick={() => (setOpen(true), setSaved(false))}>
              {t.new}
            </button>
            <span role="status">{saved ? t.saved : ""}</span>
          </p>
        )
      )}
      <p>
        <Link href={routes.account} className="quiet">
          {t.notices}
        </Link>
      </p>
    </section>
  );
}
