"use client";
import { useEffect, useRef, useState } from "react";
import { EMAIL, hashCode, isPhone, newCode, newId, records, sameContact, sessionOf, viewingKeyFor, type Interest, type Observation, type Visit } from "@ljuset/domain";
import { Icon } from "@/components/Icon";
import { useStudio, useStudioWords } from "../context";
import { isoToDay } from "./Client";
import { Field, useHomes } from "./common";
import { Qr } from "./Share";
import css from "../Studio.module.css";

const HOUR = 3_600_000;
const EVERY = 5000;

/** What Adam holds in his hand at a viewing: the sign, who is here, a note about each, and the evening's messages. */
export function ViewingMode({ listingId, day }: { listingId: string; day: string }) {
  const { circle, library, act, busy, href, refresh, gateway } = useStudio();
  const { p, format, locale } = useStudioWords();
  const homes = useHomes();
  const words = p.mode;
  const sign = useRef<HTMLDialogElement>(null);
  const [asked, setAsked] = useState(false);
  const now = new Date().toISOString();
  const today = isoToDay(now);
  const address = homes.address(listingId);
  const viewing = records(library).find((r) => r.stored.listing.id === listingId)?.home.viewings.find((v) => v.start && isoToDay(v.start) === day);
  const visits = circle.visits.filter((v) => !v.cancelledAt && sessionOf(v) === `${listingId}.${day}`);
  const here = visits.filter((v) => v.checkedInAt).sort((a, b) => b.checkedInAt!.localeCompare(a.checkedInAt!));
  const signed = visits.filter((v) => !v.checkedInAt);
  const isToday = day === today;
  const key = viewingKeyFor(circle, listingId, now);

  // Guests check in on their own phones, so the list asks again while it is being looked at.
  useEffect(() => {
    if (!isToday) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void refresh(), EVERY);
    return () => clearInterval(timer);
  }, [isToday, refresh]);

  /** The code dies a while after the viewing, so a photo of the sign opens nothing tomorrow. */
  async function show() {
    if (!key) {
      const end = viewing?.end ?? viewing?.start;
      const until = new Date(Math.max(end ? Date.parse(end) + 2 * HOUR : 0, Date.now() + 3 * HOUR)).toISOString();
      const code = newCode();
      setAsked(true);
      const ok = await act({ do: "viewing-key", listingId, ...(viewing ? { viewingId: viewing.id } : {}), until, key: { id: newId(), hash: await hashCode(code), code } });
      setAsked(false);
      if (!ok) return;
    }
    requestAnimationFrame(() => sign.current?.showModal());
  }
  const waiting = here.filter((v) => !circle.observations.find((o) => o.id === v.id)?.followedUpAt);
  return (
    <>
      <p className={css.up}>
        <a href={href("visningar")} className="quiet">
          {p.viewings.back}
        </a>
      </p>
      <div className={css.stackTight}>
        <h1 tabIndex={-1}>{address}</h1>
        <p>
          {format.day(new Date(viewing?.start ?? `${day}T12:00:00Z`))}
          {viewing?.start && ` ${format.time(new Date(viewing.start))}`}
          {viewing?.end && `–${format.time(new Date(viewing.end))}`}
        </p>
      </div>
      {day >= today && (
        <button type="button" className="action" disabled={busy || asked} onClick={show}>
          {words.qr}
        </button>
      )}
      {key?.code && gateway.tryKey && (
        <button type="button" className={css.small} onClick={() => gateway.tryKey!(key.code!, locale)}>
          {p.share.tryGuest}
        </button>
      )}
      <dialog ref={sign} className={css.sign} aria-label={words.qr}>
        <button type="button" className={css.signClose} onClick={() => sign.current?.close()}>
          <span className="sr">{words.qrClose}</span>
          <Icon name="close" />
        </button>
        {key?.code && (
          <div>
            <h2>{address}</h2>
            <Qr text={gateway.keyUrl(key.code, locale)} label={words.qr} />
            <p>{words.qrText}</p>
            <p>
              {words.until(format.time(new Date(key.expiresAt)))} {here.length > 0 && p.viewings.here(here.length)}
            </p>
          </div>
        )}
      </dialog>
      {!here.length && isToday && <p className="lead">{words.waiting}</p>}
      {here.length > 0 && (
        <section className={css.people} aria-live="polite">
          <h2>{isToday ? `${words.here} (${here.length})` : p.viewings.here(here.length)}</h2>
          <ul className={css.guests}>
            {here.map((v) => (
              <Guest key={v.id} visit={v} />
            ))}
          </ul>
        </section>
      )}
      {signed.length > 0 && (
        <section className={css.people}>
          <h2>
            {words.signed} ({signed.length})
          </h2>
          <ul className={css.lines}>
            {signed.map((v) => {
              const person = circle.people.find((x) => x.id === v.personId);
              return (
                <li key={v.id}>
                  <span>{person?.name}</span>
                  {isToday && (
                    <button type="button" className={css.second} disabled={busy} onClick={() => act({ do: "check-in", visitId: v.id, here: true })}>
                      {words.checkIn}
                      <span className="sr"> {person?.name}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {isToday && <AddGuest listingId={listingId} viewingId={viewing?.id} start={viewing?.start} />}
      {here.length > 0 && (
        <section className={css.people}>
          <h2>{words.after}</h2>
          <p className="soft">{waiting.length ? words.afterText : words.allDone}</p>
          <ul className={css.guests}>
            {here.map((v) => (
              <FollowUp key={v.id} visit={v} address={address} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Guest({ visit: v }: { visit: Visit }) {
  const { circle, act, busy, href, may } = useStudio();
  const { p, format } = useStudioWords();
  const words = p.mode;
  const person = circle.people.find((x) => x.id === v.personId);
  const old: Observation = circle.observations.find((o) => o.id === v.id) ?? { id: v.id };
  const said = circle.feedback.find((f) => f.id === v.id);
  const [note, setNote] = useState(old.note ?? "");
  /** Shown as chosen at once, while it is being saved. */
  const [picked, setPicked] = useState<Interest>();
  if (!person) return null;
  const others = sameContact(circle, person);
  const save = (next: Partial<Observation>) => {
    const { note: n, interest, ...rest } = { ...old, note: note.trim(), ...next };
    return act({ do: "observe", observation: { ...rest, ...(n ? { note: n } : {}), ...(interest ? { interest } : {}) } });
  };
  return (
    <li>
      <div className={css.stackTight}>
        <h3>{may("clients") ? <a href={href(`kund-${person.id}`)}>{person.name}</a> : person.name}</h3>
        <p className="soft">
          {format.time(new Date(v.checkedInAt!))}. {[person.phone, person.email].filter(Boolean).join(", ")}
        </p>
        {others.length > 0 && <p className="soft">{p.card.same(others.map((o) => o.name).join(", "))}</p>}
        {said && (
          <p>
            {words.said(words.interests[said.interest].toLowerCase())}
            {said.text && `. ${said.text}`}
          </p>
        )}
      </div>
      <fieldset className={css.trio}>
        <legend>{words.interest}</legend>
        {(["yes", "maybe", "no"] as Interest[]).map((x) => (
          <label key={x}>
            <input type="radio" name={`interest-${v.id}`} checked={(picked ?? old.interest) === x} onChange={() => (setPicked(x), void save({ interest: x }).then(() => setPicked(undefined)))} />
            <span>{words.interests[x]}</span>
          </label>
        ))}
      </fieldset>
      <form
        className={css.sheetForm}
        onSubmit={(e) => {
          e.preventDefault();
          void save({});
        }}
      >
        <Field label={words.note} rows={2} value={note} onChange={setNote} />
        <p className={css.choices}>
          {note.trim() !== (old.note ?? "") && (
            <button type="submit" className={css.second} disabled={busy}>
              {words.save}
            </button>
          )}
          <button type="button" className={css.small} disabled={busy} onClick={() => act({ do: "check-in", visitId: v.id, here: false })}>
            {words.checkOut}
            <span className="sr">: {person.name}</span>
          </button>
        </p>
      </form>
    </li>
  );
}

function AddGuest({ listingId, viewingId, start }: { listingId: string; viewingId?: string; start?: string }) {
  const { act, busy } = useStudio();
  const { p, locale } = useStudioWords();
  const words = p.mode;
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [wrong, setWrong] = useState<{ name?: string; contact?: string }>({});
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const reach = contact.trim();
    const bad = { ...(name.trim() ? {} : { name: p.invite.wrong.name }), ...(reach && !isPhone(reach) && !EMAIL.test(reach) ? { contact: p.invite.wrong.phone } : {}) };
    setWrong(bad);
    if (Object.keys(bad).length) return;
    const personId = newId();
    const ok = await act({ do: "guest", contact: { name: name.trim(), ...(reach ? (isPhone(reach) ? { phone: reach } : { email: reach.toLowerCase() }) : {}), language: locale }, visit: { id: newId(), personId, listingId, ...(viewingId ? { viewingId } : {}), ...(start ? { start } : {}), createdAt: new Date().toISOString() } });
    if (ok) (setName(""), setContact(""));
  }
  return (
    <details className={css.section}>
      <summary>
        <h2>{words.add}</h2>
        <span className="soft">{words.addText}</span>
      </summary>
      <form className={css.sheetForm} onSubmit={add} noValidate>
        <div className={css.facts}>
          <Field label={p.invite.name} value={name} max={120} error={wrong.name} onChange={(v) => (setName(v), setWrong({}))} />
          <Field label={words.contact} value={contact} max={200} error={wrong.contact} onChange={(v) => (setContact(v), setWrong({}))} />
        </div>
        <button type="submit" className={css.second} disabled={busy}>
          {words.addDo}
        </button>
      </form>
    </details>
  );
}

function FollowUp({ visit: v, address }: { visit: Visit; address: string }) {
  const { circle, act, busy } = useStudio();
  const { p, format } = useStudioWords();
  const words = p.mode;
  const person = circle.people.find((x) => x.id === v.personId);
  const done = circle.observations.find((o) => o.id === v.id)?.followedUpAt;
  const [text, setText] = useState(() => words.draft(person?.name.split(" ")[0] ?? "", address));
  if (!person) return null;
  return (
    <li>
      <div className={css.stackTight}>
        <h3>{person.name}</h3>
        <p className="soft">{done ? words.done(format.date(new Date(done))) : [person.phone, person.email].filter(Boolean).join(", ")}</p>
      </div>
      {!done && (
        <form
          className={css.sheetForm}
          data-wide=""
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void act({ do: "follow-up", visitId: v.id, text: text.trim() });
          }}
        >
          <Field label={words.message} rows={4} value={text} onChange={setText} />
          <p className={css.choices}>
            {(person.email || person.phone) && (
              <button type="submit" className={css.second} disabled={busy}>
                {words.send}
              </button>
            )}
            <button type="button" className={css.second} disabled={busy} onClick={() => act({ do: "follow-up", visitId: v.id })}>
              {words.called}
              <span className="sr"> {person.name}</span>
            </button>
          </p>
        </form>
      )}
    </li>
  );
}
