"use client";
import { useId, useMemo, useState } from "react";
import { MAP_AREA, PortalMap } from "@/components/PortalMap";
import { useStudioWords } from "./context";
import type { SectionProps } from "./HomeEditor";
import css from "./Studio.module.css";

/** Where the building is. A press on the map moves the pin; the numbers do the same without a map. */
export function MapSection({ label, fromSource, edit, onEdit }: SectionProps & { label: string; fromSource?: { lat: number; lng: number } }) {
  const { t } = useStudioWords();
  const words = t.home.map;
  const id = useId();
  const [open, setOpen] = useState(false);
  const [outside, setOutside] = useState(false);
  const at = edit.position ?? fromSource;
  const points = useMemo(() => (at ? [{ id: "home", label, ...at }] : []), [at, label]);
  const place = (lat: number, lng: number) => {
    const [west, south, east, north] = MAP_AREA;
    const fits = lat >= south && lat <= north && lng >= west && lng <= east;
    setOutside(!fits);
    if (fits) onEdit({ ...edit, position: { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } });
  };
  const number = (key: "lat" | "lng") => (
    <div className={css.field}>
      <label htmlFor={`${id}-${key}`}>{words[key]}</label>
      <input
        id={`${id}-${key}`}
        key={at?.[key]}
        type="number"
        step="any"
        defaultValue={at?.[key]}
        aria-invalid={outside}
        onBlur={(e) => {
          const other = document.getElementById(`${id}-${key === "lat" ? "lng" : "lat"}`) as HTMLInputElement;
          const [mine, theirs] = [e.target.valueAsNumber, other.valueAsNumber];
          if (Number.isNaN(mine) || Number.isNaN(theirs) || mine === at?.[key]) return;
          if (key === "lat") place(mine, theirs);
          else place(theirs, mine);
        }}
      />
    </div>
  );
  return (
    <details className={css.section} onToggle={(e) => e.currentTarget.open && setOpen(true)}>
      <summary>
        <h2>{t.home.sections.map}</h2>
        {edit.position && fromSource && <span className={css.flag}>{t.own}</span>}
      </summary>
      <p className="soft">{at ? words.move : words.text}</p>
      {open && <PortalMap points={points} active={at ? "home" : undefined} interactive flat onPick={place} className={css.map} />}
      <div className={css.times}>
        {number("lat")}
        {number("lng")}
      </div>
      {outside && (
        <p className={css.error} role="alert">
          {words.outside}
        </p>
      )}
      {edit.position && (
        <button type="button" className={css.second} onClick={() => onEdit({ ...edit, position: undefined })}>
          {fromSource ? t.home.back : words.clear}
        </button>
      )}
    </details>
  );
}
