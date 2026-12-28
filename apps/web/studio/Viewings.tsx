"use client";
import { useId, useState } from "react";
import { zonedTime, type Viewing } from "@ljuset/domain";
import { useStudio, useStudioWords } from "./context";
import type { SectionProps } from "./HomeEditor";
import css from "./Studio.module.css";

/** The time on the clock in Stockholm, whatever the clock of the phone says. */
const instant = (day: string, time: string) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const [h, min] = time.split(":").map(Number) as [number, number];
  return zonedTime(y, m, d, h * 60 + min).toISOString();
};

export function Viewings({ fromSource, edit, onEdit }: SectionProps & { fromSource: Viewing[] }) {
  const { t, format } = useStudioWords();
  const { busy } = useStudio();
  const words = t.home.viewings;
  const id = useId();
  const own = edit.viewings ?? [];
  const blank = { day: "", from: "", to: "", note: "" };
  const [next, setNext] = useState(blank);
  const [error, setError] = useState<"needed" | "order">();
  const set = (key: keyof typeof blank) => (e: { target: { value: string } }) => (setNext({ ...next, [key]: e.target.value }), setError(undefined));
  const time = (v: Viewing) => (v.start ? `${format.day(new Date(v.start))} ${format.time(new Date(v.start))}${v.end ? `–${format.time(new Date(v.end))}` : ""}` : (v.note ?? ""));
  function add() {
    if (!next.day || !next.from) return setError("needed");
    const start = instant(next.day, next.from);
    const end = next.to ? instant(next.day, next.to) : undefined;
    if (end && end <= start) return setError("order");
    onEdit({ ...edit, viewings: [...own, { id: `v-${crypto.randomUUID()}`, start, ...(end ? { end } : {}), ...(next.note.trim() ? { note: next.note.trim() } : {}), bookable: true }].sort((a, b) => (a.start ?? "").localeCompare(b.start ?? "")) });
    setNext(blank);
  }
  const field = (key: keyof typeof blank, label: string, type: string) => (
    <div className={css.field}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} type={type} value={next[key]} aria-invalid={!!error && (key === "day" || key === "from" || (error === "order" && key === "to"))} aria-describedby={error && `${id}-error`} onChange={set(key)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} />
    </div>
  );
  return (
    <details className={css.section}>
      <summary>
        <h2>{t.home.sections.viewings}</h2>
        <span className="soft">{fromSource.length + own.length || ""}</span>
      </summary>
      {!fromSource.length && !own.length && <p className="soft">{words.none}</p>}
      <ul className={css.lines}>
        {fromSource.map((v) => (
          <li key={v.id}>
            <span>{time(v)}</span>
            <span className="soft">{t.fromSource}</span>
          </li>
        ))}
        {own.map((v) => (
          <li key={v.id}>
            <span>
              {time(v)}
              {v.note && <span className="soft"> {v.note}</span>}
            </span>
            <button type="button" className={css.small} onClick={() => onEdit({ ...edit, viewings: own.filter((x) => x !== v) })}>
              {t.remove}
              <span className="sr">: {time(v)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className={css.times}>
        {field("day", words.day, "date")}
        {field("from", words.from, "time")}
        {field("to", words.to, "time")}
        {field("note", words.note, "text")}
      </div>
      {error && (
        <p id={`${id}-error`} className={css.error} role="alert">
          {words[error]}
        </p>
      )}
      <button type="button" className={css.second} disabled={busy} onClick={add}>
        {words.add}
      </button>
    </details>
  );
}
