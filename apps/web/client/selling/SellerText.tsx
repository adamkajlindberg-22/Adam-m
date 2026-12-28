"use client";
import { useId, useState } from "react";
import { lastTextAnswer, lastTextRequest, newId, type AskedText, type Person } from "@ljuset/domain";
import { sellingTexts } from "@ljuset/i18n/selling";
import { useMe } from "../me";
import { useClientWords } from "../words";
import css from "../Client.module.css";
import own from "./Selling.module.css";

/** What the seller says yes to. A new wording gets a new version, and the old answers keep the words they were given to. */
export const TEXT_VERSION = "2026-12-28";

/** The words as they stand on the page of the home. They are always in Swedish: that is what the listing says. */
function Words({ words: w }: { words: AskedText }) {
  return (
    <div className={own.words} lang="sv">
      {w.headline && <p className={own.headline}>{w.headline}</p>}
      {w.highlights.length > 0 && (
        <ul>
          {w.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
      {[...w.description, ...w.areaTexts].map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}

/** Adam's question about the words, with a yes or a wish. */
export function SellerText({ listingId, person }: { listingId: string; person: Person }) {
  const { t, format, say, locale } = useClientWords();
  const { circle, send, busy, error } = useMe();
  const id = useId();
  const { text: w } = sellingTexts(locale).sale;
  const request = lastTextRequest(circle, listingId);
  const last = request && lastTextAnswer(circle, request.id);
  const [note, setNote] = useState(last?.note ?? "");
  const [changing, setChanging] = useState(false);
  const [name, setName] = useState("");
  const [missing, setMissing] = useState(false);
  if (!request) return null;
  const wish = note.trim();

  async function answer() {
    if (!name.trim()) {
      setMissing(true);
      return void document.getElementById(id)?.focus();
    }
    if (await send({ do: "text", id: newId(), requestId: request!.id, says: wish ? "changes" : "yes", name: name.trim(), ...(wish ? { note: wish } : {}), text: wish ? w.wish : w.terms, version: `${TEXT_VERSION} ${locale}` })) setChanging(false);
  }

  if (last && !changing) {
    return (
      <div className={own.said}>
        <h3>{w.title}</h3>
        <p>{(last.says === "yes" ? w.saidYes : w.saidWish)(format.date(new Date(last.at)))}</p>
        {last.note && <p className={css.quote}>{last.note}</p>}
        <details>
          <summary>{w.show}</summary>
          <Words words={request.words} />
        </details>
        <button type="button" className={css.second} onClick={() => setChanging(true)}>
          {w.again}
        </button>
      </div>
    );
  }
  return (
    <div className={own.said}>
      <h3>{w.title}</h3>
      <p>{w.text}</p>
      <Words words={request.words} />
      <div className={css.consent}>
        <div className={css.field}>
          <label htmlFor={`${id}-note`}>
            {w.note} <span className="soft">{w.noteHint}</span>
          </label>
          <textarea id={`${id}-note`} rows={3} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <p className={wish ? undefined : css.terms} aria-live="polite">
          {wish ? w.wish : w.terms}
        </p>
        <div className={css.field}>
          <label htmlFor={id}>{t.room.sell.name}</label>
          <input id={id} autoComplete="name" value={name} placeholder={person.name} aria-invalid={missing} aria-describedby={missing ? `${id}-error` : undefined} onChange={(e) => (setName(e.target.value), setMissing(false))} />
          {missing && (
            <p id={`${id}-error`} className={css.error}>
              {t.account.wrong.name}
            </p>
          )}
        </div>
        <button type="button" className="action" disabled={busy} onClick={() => void answer()}>
          {wish ? w.send : w.yes}
        </button>
        {error && (
          <p className={css.error} role="alert">
            {say.form.failed}
          </p>
        )}
      </div>
    </div>
  );
}
