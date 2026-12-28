"use client";
import { useId, useState } from "react";
import { lastConsent, newId, previewIsOn, type Person } from "@ljuset/domain";
import { useMe } from "../me";
import { useClientWords } from "../words";
import css from "../Client.module.css";

/** What the seller says yes to. A new wording gets a new version, and the old answers keep the words they were given to. */
export const CONSENT_VERSION = "2026-12-28";

/** The written yes or no to showing the home to a few before everyone else. */
export function PreviewConsent({ listingId, person, now }: { listingId: string; person: Person; now: string }) {
  const { t, format, say, locale } = useClientWords();
  const { circle, send, busy, error } = useMe();
  const id = useId();
  const words = t.room.sell;
  const last = lastConsent(circle, listingId);
  const [changing, setChanging] = useState(false);
  const [name, setName] = useState("");
  const [missing, setMissing] = useState(false);
  const days = circle.rules.preview?.days;
  const running = circle.previews.find((p) => p.listingId === listingId && previewIsOn(p, now));
  async function answer(says: "yes" | "no") {
    if (!name.trim()) {
      setMissing(true);
      return void document.getElementById(id)?.focus();
    }
    if (await send({ do: "consent", id: newId(), listingId, says, name: name.trim(), text: words.terms(days!), version: `${CONSENT_VERSION} ${locale}` })) setChanging(false);
  }
  return (
    <div className={css.consent}>
      <h3>{words.consent}</h3>
      {running && <p>{words.running(format.date(new Date(running.until)))}</p>}
      {!days ? (
        <p className="soft">{words.off}</p>
      ) : last && !changing ? (
        <>
          <p>{(last.says === "yes" ? words.saidYes : words.saidNo)(format.date(new Date(last.at)))}</p>
          <button type="button" className={css.second} onClick={() => setChanging(true)}>
            {words.change}
          </button>
        </>
      ) : (
        <>
          <p>{words.explain}</p>
          <p className={css.terms}>{words.terms(days)}</p>
          <div className={css.field}>
            <label htmlFor={id}>{words.name}</label>
            <input id={id} autoComplete="name" value={name} placeholder={person.name} aria-invalid={missing} aria-describedby={missing ? `${id}-error` : undefined} onChange={(e) => (setName(e.target.value), setMissing(false))} />
            {missing && (
              <p id={`${id}-error`} className={css.error}>
                {t.account.wrong.name}
              </p>
            )}
          </div>
          <p className={css.acts}>
            <button type="button" className={css.second} disabled={busy} onClick={() => answer("yes")}>
              {words.yes}
            </button>
            <button type="button" className={css.second} disabled={busy} onClick={() => answer("no")}>
              {words.no}
            </button>
          </p>
          {error && (
            <p className={css.error} role="alert">
              {say.form.failed}
            </p>
          )}
        </>
      )}
    </div>
  );
}
