"use client";
import { useId, useMemo, useState } from "react";
import { distance, type HomeSummary } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { PortalMap } from "@/components/PortalMap";
import { MOST_PLACES, places, type Spot } from "@/lib/places-store";
import { useWords } from "@/lib/words";
import client from "@/client/Client.module.css";
import css from "./Places.module.css";

export const usePlaces = places.use;

/** As the crow flies, and rounded so that nobody takes it for the way there. */
export function useFar() {
  const { format } = useWords();
  return (home: Pick<HomeSummary, "position">, spot: Spot) => {
    if (!home.position) return undefined;
    const km = distance(home.position, spot);
    return km < 0.95 ? `${Math.max(50, Math.round(km * 20) * 50)}\u00a0m` : `${format.decimal(km)}\u00a0km`;
  };
}

/** Somewhere of the visitor's own to measure from: a known place by name, or a spot on the map. */
export function Places({ known }: { known: Spot[] }) {
  const { locale } = useWords();
  const t = knowledgeTexts(locale).compare;
  const id = useId();
  const mine = usePlaces();
  const [name, setName] = useState("");
  const [wrong, setWrong] = useState(false);
  const [pointing, setPointing] = useState(false);
  const [spot, setSpot] = useState<{ lat: number; lng: number }>();
  const pins = useMemo(() => (spot ? [{ id: "new", label: "", ...spot }] : []), [spot]);
  const byName = useMemo(() => new Map(known.map((k) => [k.name.toLocaleLowerCase("sv"), k])), [known]);

  function add(e: React.FormEvent) {
    e.preventDefault();
    const said = name.trim();
    const found = pointing ? (spot && said ? { name: said.slice(0, 80), ...spot } : undefined) : byName.get(said.toLocaleLowerCase("sv"));
    if (!found) return setWrong(true);
    if (!mine.some((p) => p.name === found.name)) places.set([...mine, found].slice(0, MOST_PLACES));
    setName("");
    setSpot(undefined);
    setPointing(false);
    setWrong(false);
  }
  return (
    <section className={css.places} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t.places}</h2>
      <div>
        <p>{t.placesText}</p>
        {mine.length > 0 && (
          <ul className={css.mine}>
            {mine.map((p) => (
              <li key={p.name}>
                {p.name}
                <button type="button" className={client.small} aria-label={t.remove(p.name)} onClick={() => places.set(mine.filter((x) => x !== p))}>
                  {knowledgeTexts(locale).wish.remove}
                </button>
              </li>
            ))}
          </ul>
        )}
        {mine.length >= MOST_PLACES ? (
          <p className="soft">{t.full}</p>
        ) : (
          <form onSubmit={add} className={css.form} noValidate>
            {pointing && (
              <>
                <p className="soft">{t.pointed}</p>
                <PortalMap points={pins} flat interactive onPick={(lat, lng) => (setSpot({ lat, lng }), setWrong(false))} className={css.map} />
              </>
            )}
            <div className={client.field}>
              <label htmlFor={id}>{pointing ? t.name : t.place}</label>
              <input id={id} list={pointing ? undefined : `${id}-known`} autoComplete="off" value={name} placeholder={pointing ? undefined : t.placeHint} aria-invalid={wrong} aria-describedby={wrong ? `${id}-wrong` : undefined} onChange={(e) => (setName(e.target.value), setWrong(false))} />
              {!pointing && (
                <datalist id={`${id}-known`}>
                  {known.map((k) => (
                    <option key={`${k.name}${k.lat}`} value={k.name} />
                  ))}
                </datalist>
              )}
              {wrong && (
                <p id={`${id}-wrong`} className={client.error} role="alert">
                  {pointing ? (spot ? t.name : t.pointed) : t.unknown}
                </p>
              )}
            </div>
            <p className={client.acts}>
              <button type="submit" className={client.second}>
                {t.add}
              </button>
              <button type="button" className={client.small} onClick={() => (setPointing(!pointing), setWrong(false), setSpot(undefined))}>
                {pointing ? t.placeHint : t.onMap}
              </button>
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
