"use client";
import { useId } from "react";
import { englishText, factOf, factSpec, isWords, writeFact, type Draft, type DraftError, type FactKey, type FactValue, type Listing } from "@ljuset/domain";
import { useStudio, useStudioWords } from "./context";
import css from "./Studio.module.css";

interface Props {
  field: FactKey;
  listing?: Listing;
  /** A home Adam entered himself has no other source to compare with. */
  own: boolean;
  draft: Draft;
  error?: DraftError;
  onChange: (draft: Draft) => void;
}

/** One fact: what is shown now, where it comes from, and the way back to what the source says. */
export function FactField({ field, listing, own, draft, error, onChange }: Props) {
  const { t, format, fact } = useStudioWords();
  const { library } = useStudio();
  const id = useId();
  const { kind, options } = factSpec(field);
  const source = listing && factOf(listing, field);
  const saved = own ? source : (draft.edit.set?.[field] ?? source);
  const show = (v: FactValue | undefined) => (kind === "money" && typeof v === "number" ? format.number(v) : writeFact(field, v));
  const text = draft.text[field] ?? show(saved);
  const mine = own ? !!text.trim() : draft.text[field] !== undefined ? !!text.trim() && text.trim() !== show(source).trim() : draft.edit.set?.[field] !== undefined;
  const held = draft.edit.hidden?.find((h) => h.field === field);
  const hidden = held && !mine;
  const type = (value: string) => onChange({ ...draft, text: { ...draft.text, [field]: value } });
  const english = draft.english[field] ?? englishText(library, draft.edit, field, saved);

  const hint = [t.hints[field] && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const common = { id, value: text, "aria-invalid": !!error, "aria-describedby": hint, onChange: (e: { target: { value: string } }) => type(e.target.value) };
  const long = kind === "long" || kind === "lines" || kind === "paragraphs";
  const message = !error ? undefined : error.kind === "missing" ? t.home.needAddress : error.kind === "english" ? t.englishCount(error.count) : (t.wrong[kind as keyof typeof t.wrong] ?? t.wrong.other);

  return (
    <div className={css.fact} data-mine={(mine && !own) || undefined} data-wide={long || undefined}>
      <div className={css.field}>
        <div className={css.labels}>
          <label htmlFor={id}>{t.facts[field]}</label>
          {!own && (hidden || source !== undefined) && !mine && (
            <button
              type="button"
              className={css.small}
              onClick={() => onChange({ ...draft, edit: { ...draft.edit, hidden: hidden ? draft.edit.hidden!.filter((h) => h !== held) : [...(draft.edit.hidden ?? []), { field, reason: { sv: "Dold av Adam", en: "Hidden by Adam" }, settled: true }] } })}
            >
              {hidden ? t.home.show : t.home.hide}
              <span className="sr">: {t.facts[field]}</span>
            </button>
          )}
        </div>
        {kind === "choice" || kind === "yesno" ? (
          <select {...common}>
            <option value="">{t.choose}</option>
            {(options ?? ["ja", "nej"]).map((o) => (
              <option key={o} value={o}>
                {options ? fact(field, o) : o === "ja" ? t.yes : t.no}
              </option>
            ))}
          </select>
        ) : (
          <span className={css.unit}>
            {long ? <textarea rows={kind === "paragraphs" ? 8 : 3} {...common} /> : <input inputMode={kind === "text" ? undefined : "decimal"} autoComplete="off" {...common} />}
            {t.units[field] && <span aria-hidden="true">{t.units[field]}</span>}
          </span>
        )}
        {t.hints[field] && (
          <p id={`${id}-hint`} className="soft">
            {t.hints[field]}
          </p>
        )}
        {error && (
          <p id={`${id}-error`} className={css.error}>
            {message}
          </p>
        )}
        {hidden && <p className={css.flag}>{t.home.hiddenFact}</p>}
      </div>
      {mine && isWords(field) && (
        <div className={css.field}>
          <label htmlFor={`${id}-en`}>
            {t.english}
            <span className="sr">: {t.facts[field]}</span>
          </label>
          {long ? (
            <textarea id={`${id}-en`} lang="en" rows={kind === "paragraphs" ? 6 : 3} value={english} aria-describedby={`${id}-en-hint`} onChange={(e) => onChange({ ...draft, english: { ...draft.english, [field]: e.target.value } })} />
          ) : (
            <input id={`${id}-en`} lang="en" value={english} aria-describedby={`${id}-en-hint`} onChange={(e) => onChange({ ...draft, english: { ...draft.english, [field]: e.target.value } })} />
          )}
          <p id={`${id}-en-hint`} className="soft">
            {t.englishHint}
          </p>
        </div>
      )}
      {mine && !own && (
        <div className={css.origin}>
          <p>
            <span className="soft">{t.fromSource}</span> {fact(field, source)}
          </p>
          <button type="button" className={css.small} onClick={() => type("")}>
            {t.home.back}
            <span className="sr">: {t.facts[field]}</span>
          </button>
        </div>
      )}
    </div>
  );
}
