"use client";
import { useId, useRef, useState } from "react";
import { newId, type HomeSummary } from "@ljuset/domain";
import { useMe } from "./me";
import { useClientWords } from "./words";
import css from "./Client.module.css";

/**
 * Asking Adam, and what he has answered. In the room it holds everything. On the pages about one thing `about` names a
 * home, or is empty for what belongs to no home.
 */
export function Questions({ homes, about: only, title, text: lead }: { homes: HomeSummary[]; about?: string; title?: string; text?: string }) {
  const { t, format, say } = useClientWords();
  const { circle, send, busy, error } = useMe();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [about, setAbout] = useState(only ?? "");
  const [text, setText] = useState("");
  const asked = circle.questions.filter((q) => only === undefined || (q.listingId ?? "") === only).reverse();
  const home = (listing?: string) => homes.find((h) => h.id === listing)?.address;
  const date = (iso: string) => format.date(new Date(iso));
  return (
    <section id="fragor" className={css.part}>
      <h2>{title ?? t.room.ask}</h2>
      {lead && <p className="lead">{lead}</p>}
      <form
        ref={form}
        className={css.ask}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return form.current?.querySelector("textarea")?.focus();
          if (await send({ do: "ask", id: newId(), kind: "question", text: text.trim(), ...(about ? { listingId: about } : {}) })) setText("");
        }}
      >
        {only === undefined && (
          <div className={css.field}>
            <label htmlFor={`${id}-about`}>{t.room.about}</label>
            <select id={`${id}-about`} value={about} onChange={(e) => setAbout(e.target.value)}>
              <option value="">{t.room.aboutNone}</option>
              {homes.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.address}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className={css.field}>
          <label htmlFor={id}>{t.room.askLabel}</label>
          <textarea id={id} rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <button type="submit" className="action" disabled={busy}>
          {t.room.askSend}
        </button>
        {error && (
          <p className={css.error} role="alert">
            {error === "wait" ? say.form.wait : say.form.failed}
          </p>
        )}
      </form>
      {asked.length > 0 && (
        <ul className={css.talk} aria-live="polite">
          {asked.map((q) => (
            <li key={q.id}>
              <p className="soft">
                {t.room.asked(date(q.at))}
                {home(q.listingId) && `, ${home(q.listingId)}`}
              </p>
              <p className={css.quote}>{q.text}</p>
              {q.answer ? (
                <div className={css.says}>
                  <p>{q.answer}</p>
                  <p className="soft">{t.room.answered(date(q.answeredAt!))}</p>
                </div>
              ) : (
                <p className="soft">{t.room.waiting}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
