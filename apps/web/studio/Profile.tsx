"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { OWN, type ProfileEdit, type Quote } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import { useStudio, useStudioWords } from "./context";
import { Chooser } from "./Pictures";
import { Thumb } from "./Thumb";
import css from "./Studio.module.css";

const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
const blank: ProfileEdit = { set: {}, quotes: [] };

/** Adam's own words about himself over the ones at Mäklarringen, and what clients have said and agreed to. */
export function Profile() {
  const { library, send, upload, busy } = useStudio();
  const { t } = useStudioWords();
  const { routes } = useWords();
  const words = t.profile;
  const id = useId();
  const agent = library.stores.find((s) => s.source !== OWN)?.agent;
  const saved = library.profile ?? blank;
  const [edit, setEdit] = useState<ProfileEdit>(saved);
  const [about, setAbout] = useState<string>();
  const [english, setEnglish] = useState<string>();
  const [dirty, setDirty] = useState(false);
  const [problem, setProblem] = useState<"english" | string>();
  const change = (next: Partial<ProfileEdit>) => {
    setEdit({ ...edit, ...next });
    setDirty(true);
    setProblem(undefined);
  };
  const sourceAbout = (agent?.about ?? []).join("\n\n");
  const aboutText = about ?? (edit.set.about?.join("\n\n") || sourceAbout);
  const ownAbout = paragraphs(aboutText).join("\n\n") !== sourceAbout && paragraphs(aboutText).length > 0;
  const englishText = english ?? (edit.set.about ?? []).map((p) => edit.english?.[p] ?? "").join("\n\n").trim();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const open = edit.quotes.find((q) => !q.text.trim() || !q.author.trim());
    if (open) return setProblem(open.id);
    const parts = paragraphs(aboutText);
    const translated = paragraphs(englishText);
    if (ownAbout && translated.length && translated.length !== parts.length) return setProblem("english");
    const { about: _old, ...set } = edit.set;
    const next: ProfileEdit = {
      ...edit,
      set: Object.fromEntries(Object.entries({ ...set, ...(ownAbout ? { about: parts } : {}) }).filter(([, v]) => v)),
      english: ownAbout && translated.length ? Object.fromEntries(parts.map((p, i) => [p, translated[i]!])) : {},
    };
    if (await send({ do: "profile", profile: next })) {
      setEdit(next);
      setAbout(undefined);
      setEnglish(undefined);
      setDirty(false);
    }
  }
  const line = (key: "title" | "phone") => {
    const source = agent?.[key] ?? "";
    const mine = edit.set[key] !== undefined && edit.set[key] !== source;
    return (
      <div className={css.fact} data-mine={mine || undefined}>
        <div className={css.field}>
          <label htmlFor={`${id}-${key}`}>{words.fields[key]}</label>
          <input id={`${id}-${key}`} value={edit.set[key] ?? source} onChange={(e) => change({ set: { ...edit.set, [key]: e.target.value === source ? undefined : e.target.value } })} />
        </div>
        {mine && <Origin text={source} onBack={() => change({ set: { ...edit.set, [key]: undefined } })} />}
      </div>
    );
  };
  const putQuote = (quote: Quote, next: Partial<Quote>) => change({ quotes: edit.quotes.map((q) => (q.id === quote.id ? { ...q, ...next } : q)) });

  return (
    <>
      <h1 tabIndex={-1}>{words.title}</h1>
      <p className="lead">{words.text}</p>
      <p>
        <Link href={routes.agent} className="quiet">
          {words.see}
        </Link>
      </p>
      <form className={css.form} onSubmit={save} noValidate>
        <div className={css.profile}>
          <div className={css.portrait}>
            <Thumb id={edit.portrait ?? "agent"} sizes="16rem" alt={words.portraitAlt} cutOut />
            <Chooser
              label={words.portrait}
              accept="image/*"
              disabled={busy}
              onFiles={async (files) => {
                const [kept] = await upload(files.slice(0, 1), "photo");
                if (kept) change({ portrait: kept.id });
              }}
            />
            {edit.portrait && (
              <button type="button" className={css.small} onClick={() => change({ portrait: undefined })}>
                {words.portraitBack}
              </button>
            )}
          </div>
          <div className={css.stack}>
            {line("title")}
            {line("phone")}
            <div className={css.fact} data-mine={ownAbout || undefined}>
              <div className={css.field}>
                <label htmlFor={`${id}-about`}>{words.fields.about}</label>
                <textarea id={`${id}-about`} rows={10} value={aboutText} aria-describedby={`${id}-about-hint`} onChange={(e) => (setAbout(e.target.value), setDirty(true), setProblem(undefined))} />
                <p id={`${id}-about-hint`} className="soft">
                  {t.hints.description}
                </p>
              </div>
              {ownAbout && (
                <div className={css.field}>
                  <label htmlFor={`${id}-en`}>{t.english}</label>
                  <textarea id={`${id}-en`} lang="en" rows={8} value={englishText} aria-invalid={problem === "english"} aria-describedby={`${id}-en-hint`} onChange={(e) => (setEnglish(e.target.value), setDirty(true), setProblem(undefined))} />
                  <p id={`${id}-en-hint`} className={problem === "english" ? css.error : "soft"}>
                    {problem === "english" ? t.englishCount(paragraphs(aboutText).length) : t.englishHint}
                  </p>
                </div>
              )}
              {ownAbout && <Origin text={sourceAbout} onBack={() => (setAbout(sourceAbout), setEnglish(undefined), setDirty(true))} />}
            </div>
          </div>
        </div>

        <section className={css.quotes}>
          <h2>{words.quotes.title}</h2>
          <p>{words.quotes.text}</p>
          <p className="soft">{words.quotes.booli}</p>
          {edit.quotes.map((q) => (
            <fieldset key={q.id} className={css.quote}>
              <legend>{q.consentAt ? words.quotes.shown : words.quotes.waiting}</legend>
              <div className={css.field}>
                <label htmlFor={`${id}-${q.id}`}>{words.quotes.words}</label>
                <textarea id={`${id}-${q.id}`} rows={3} value={q.text} aria-invalid={problem === q.id && !q.text.trim()} onChange={(e) => putQuote(q, { text: e.target.value })} />
              </div>
              <div className={css.field}>
                <label htmlFor={`${id}-${q.id}-en`}>{t.english}</label>
                <textarea id={`${id}-${q.id}-en`} lang="en" rows={2} value={q.english ?? ""} onChange={(e) => putQuote(q, { english: e.target.value || undefined })} />
              </div>
              <div className={css.row}>
                <div className={css.field}>
                  <label htmlFor={`${id}-${q.id}-who`}>{words.quotes.author}</label>
                  <input id={`${id}-${q.id}-who`} value={q.author} maxLength={300} aria-invalid={problem === q.id && !q.author.trim()} onChange={(e) => putQuote(q, { author: e.target.value })} />
                </div>
                <div className={css.field}>
                  <label htmlFor={`${id}-${q.id}-yes`}>{words.quotes.consent}</label>
                  <input id={`${id}-${q.id}-yes`} type="date" value={q.consentAt?.slice(0, 10) ?? ""} onChange={(e) => putQuote(q, { consentAt: e.target.value || undefined })} />
                </div>
                <button type="button" className={css.small} onClick={() => change({ quotes: edit.quotes.filter((x) => x.id !== q.id) })}>
                  {t.remove}
                  <span className="sr">: {q.author}</span>
                </button>
              </div>
              {problem === q.id && (
                <p className={css.error} role="alert">
                  {words.quotes.needed}
                </p>
              )}
            </fieldset>
          ))}
          <button type="button" className={css.second} onClick={() => change({ quotes: [...edit.quotes, { id: `q-${crypto.randomUUID()}`, text: "", author: "" }] })}>
            {words.quotes.add}
          </button>
        </section>
        {dirty && (
          <div className={css.bar}>
            <p>{t.unsaved}</p>
            <button
              type="button"
              className={css.second}
              disabled={busy}
              onClick={() => {
                setEdit(saved);
                setAbout(undefined);
                setEnglish(undefined);
                setDirty(false);
                setProblem(undefined);
              }}
            >
              {t.undo}
            </button>
            <button type="submit" className="action" disabled={busy}>
              {busy ? t.saving : t.save}
            </button>
          </div>
        )}
      </form>
    </>
  );
}

function Origin({ text, onBack }: { text: string; onBack: () => void }) {
  const { t } = useStudioWords();
  return (
    <div className={css.origin}>
      <p>
        <span className="soft">{t.fromSource}</span> {text || t.empty}
      </p>
      <button type="button" className={css.small} onClick={onBack}>
        {t.home.back}
      </button>
    </div>
  );
}
