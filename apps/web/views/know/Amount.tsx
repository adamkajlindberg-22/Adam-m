"use client";
import { useId, useState, type ReactNode } from "react";
import { useWords } from "@/lib/words";
import css from "./Calculator.module.css";

const digits = (s: string) => Number(s.replace(/\D/g, "")) || 0;

interface Props {
  label: string;
  value: number;
  onChange: (n: number) => void;
  /** Leaves out the slider when it is not given. */
  max?: number;
  step?: number;
  note?: ReactNode;
  /** The field is empty rather than zero. */
  empty?: boolean;
}
/** A sum in kronor, typed or drawn. */
export function Amount({ label, value, onChange, max = 0, step = 10_000, note, empty }: Props) {
  const { format, locale } = useWords();
  const id = useId();
  return (
    <div className={css.field}>
      <label htmlFor={id}>{label}</label>
      <div className={css.amount}>
        <input id={id} inputMode="numeric" autoComplete="off" value={value || (!empty && max) ? format.number(value) : ""} onChange={(e) => onChange(Math.min(999_999_999, digits(e.target.value)))} aria-describedby={note ? `${id}-note` : undefined} />
        <span aria-hidden="true">{locale === "sv" ? "kr" : "SEK"}</span>
      </div>
      {max > 0 && <input type="range" min={0} max={max} step={step} value={Math.min(value, max)} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} aria-valuetext={format.money(value)} />}
      {note && (
        <p id={`${id}-note`} className="soft">
          {note}
        </p>
      )}
    </div>
  );
}

/** A share in percent, with a decimal comma or point as the hand writes it. */
export function Percent({ label, value, onChange, max, step = 0.1, note, slider = true }: { label: string; value: number; onChange: (n: number) => void; max: number; step?: number; note?: ReactNode; slider?: boolean }) {
  const { format, locale } = useWords();
  const id = useId();
  // What is being typed is left alone until it is a number.
  const [typed, setTyped] = useState<string>();
  return (
    <div className={css.field}>
      <label htmlFor={id}>{label}</label>
      <div className={css.amount}>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={typed ?? new Intl.NumberFormat(locale === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: 2 }).format(value)}
          onChange={(e) => {
            const text = e.target.value.replace(/[^\d.,]/g, "").slice(0, 5);
            setTyped(text);
            const n = Number(text.replace(",", "."));
            if (text && Number.isFinite(n)) onChange(Math.min(max, n));
          }}
          onBlur={() => setTyped(undefined)}
          aria-describedby={note ? `${id}-note` : undefined}
        />
        <span aria-hidden="true">%</span>
      </div>
      {slider && <input type="range" min={0} max={max} step={step} value={value} onChange={(e) => (setTyped(undefined), onChange(Number(e.target.value)))} aria-label={label} aria-valuetext={format.percent(value / 100, 2)} />}
      {note && (
        <p id={`${id}-note`} className="soft">
          {note}
        </p>
      )}
    </div>
  );
}
