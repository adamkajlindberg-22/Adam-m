"use client";
import { useId, useState } from "react";
import { alteredWords, lastAnswer, lastRequest, newId, type AskedPicture, type AskedView, type Person, type Picture } from "@ljuset/domain";
import type { Locale } from "@ljuset/i18n";
import { Altered } from "@/components/Altered";
import { Compare } from "@/components/Compare";
import { canCompare, Gallery, useGallery, Zoomable } from "@/components/Gallery";
import { Photo } from "@/components/Photo";
import { useMe } from "./me";
import { useClientWords } from "./words";
import css from "./Client.module.css";
import own from "./SellerPictures.module.css";

/** What the seller says yes to. A new wording gets a new version, and the old answers keep the words they were given to. */
export const PICTURES_VERSION = "2026-12-28";

/** The picture as visitors will see it, label and all. */
function shown({ picture, label = picture.declared, original, id }: AskedView, asked: AskedPicture | undefined, alt: string, locale: Locale): Picture {
  const what = alteredWords(label?.[locale], asked?.what);
  const { declared: _d, ...file } = picture;
  return { ...file, id, alt, ...(what ? { altered: { what, ...(label?.ai ? { ai: true } : {}), ...(original ? { original: { ...original, id: `${id}-original`, alt } } : {}) } } : {}) };
}

/** Adam's question about the pictures, with a yes for all of them or a wish for some. */
export function SellerPictures({ listingId, person }: { listingId: string; person: Person }) {
  const { t, format, say, locale } = useClientWords();
  const { circle, send, busy, error } = useMe();
  const id = useId();
  const words = t.room.sell.pictures;
  const request = lastRequest(circle, listingId);
  const last = request && lastAnswer(circle, request.id);
  const [notes, setNotes] = useState<Record<string, string>>(last?.notes ?? {});
  const [changing, setChanging] = useState(false);
  const [name, setName] = useState("");
  const [missing, setMissing] = useState(false);
  if (!request?.views?.length) return null;

  const asked = new Map(request.pictures.map((p) => [p.id, p]));
  const pictures = request.views.map((v, i) => shown(v, asked.get(v.id), (locale === "sv" && asked.get(v.id)?.alt) || words.nameless(i + 1), locale));
  const altered = pictures.filter((p) => p.altered);
  const wishes = Object.values(notes).filter((n) => n.trim()).length;
  const terms = words.terms(pictures.length, altered.length);
  const open = !last || changing;

  async function answer() {
    if (!name.trim()) {
      setMissing(true);
      document.getElementById(id)?.focus();
      return;
    }
    const kept = Object.fromEntries(Object.entries(notes).filter(([, n]) => n.trim()));
    const done = await send({ do: "pictures", id: newId(), requestId: request!.id, says: wishes ? "changes" : "yes", name: name.trim(), notes: kept, text: wishes ? words.wishes(wishes) : terms, version: `${PICTURES_VERSION} ${locale}` });
    if (done) setChanging(false);
  }
  const foot = (p: Picture) =>
    open ? (
      <div className={css.field}>
        <label htmlFor={`${id}-${p.id}`}>
          {words.note} <span className="soft">{words.noteHint}</span>
        </label>
        <textarea id={`${id}-${p.id}`} className={own.note} rows={2} maxLength={1000} value={notes[p.id] ?? ""} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
      </div>
    ) : (
      notes[p.id] && (
        <p>
          <span className="soft">{words.noted}:</span> {notes[p.id]}
        </p>
      )
    );

  return (
    <Gallery pictures={pictures} foot={foot}>
      <div className={own.pictures}>
        <h3>{words.title}</h3>
        {open && <p>{words.text}</p>}
        {last && !changing && (
          <div className={own.said}>
            <p>{(last.says === "yes" ? words.saidYes : words.saidWishes)(format.date(new Date(last.at)))}</p>
            <button type="button" className={css.second} onClick={() => setChanging(true)}>
              {words.again}
            </button>
          </div>
        )}
        {altered.length > 0 && (
          <section className={own.altered}>
            <h4>{words.altered}</h4>
            <p className="soft">{words.alteredText}</p>
            <ul>
              {altered.map((p) => (
                <li key={p.id}>
                  <Large picture={p} />
                  <Wish picture={p} note={notes[p.id]} open={open} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {pictures.length > altered.length && (
          <section>
            {altered.length > 0 && <h4>{words.others}</h4>}
            <ul className={own.grid}>
              {pictures
                .filter((p) => !p.altered)
                .map((p) => (
                  <li key={p.id} data-noted={!!notes[p.id]?.trim() || undefined}>
                    <Zoomable picture={p} sizes="(min-width: 60rem) 24vw, 50vw" />
                    {notes[p.id]?.trim() && (
                      <p>
                        <span className="soft">{words.noted}:</span> {notes[p.id]}
                      </p>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        )}
        {open && (
          <div className={css.consent}>
            <p className={wishes ? undefined : css.terms} aria-live="polite">
              {wishes ? words.wishes(wishes) : terms}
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
              {wishes ? words.send : words.yes}
            </button>
            {error && (
              <p className={css.error} role="alert">
                {say.form.failed}
              </p>
            )}
          </div>
        )}
      </div>
    </Gallery>
  );
}

/** An altered picture with its original under it, ready to be compared without opening anything. */
function Large({ picture: p }: { picture: Picture }) {
  const { say } = useClientWords();
  const sizes = "(min-width: 60rem) 60vw, 100vw";
  if (!canCompare(p)) return <Zoomable picture={p} sizes={sizes} />;
  return (
    <figure className={own.compare} style={{ aspectRatio: p.width / p.height }}>
      <Compare words={say.home.walk} before={<Photo picture={p.altered!.original!} sizes={sizes} />} after={<Photo picture={p} sizes={sizes} alt="" />} />
      <Altered picture={p} />
    </figure>
  );
}
function Wish({ picture: p, note, open }: { picture: Picture; note?: string; open: boolean }) {
  const { t } = useClientWords();
  const words = t.room.sell.pictures;
  const show = useGallery();
  return (
    <div className={own.wish}>
      <p>{p.alt}</p>
      {note?.trim() && (
        <p>
          <span className="soft">{words.noted}:</span> {note}
        </p>
      )}
      {open && (
        <button type="button" className="quiet" onClick={() => show(p.id)}>
          {note?.trim() ? words.change : words.wish}
          <span className="sr">: {p.alt}</span>
        </button>
      )}
    </div>
  );
}
