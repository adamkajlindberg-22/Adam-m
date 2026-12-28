"use client";
import { useRef, useState } from "react";
import { EMAIL, hashCode, isOwner, isPhone, KEY_DAYS, keyState, newCode, newId, sameContact, STAFF_PARTS, zonedTime, type ClientCard, type ClientQuestion, type ClientRoom, type HomeLink, type Person, type Role } from "@ljuset/domain";
import { useStudio, useStudioWords } from "../context";
import { handed } from "../handed";
import { IntakeList } from "../mandates/Intakes";
import { Thumb } from "../Thumb";
import { Answer } from "./Desk";
import { Choice, Field, Tick, useHomes } from "./common";
import { Share } from "./Share";
import { Recorder } from "./Recorder";
import css from "../Studio.module.css";

/** Noon in Stockholm, so that a day stays the same day wherever the clock stands. */
export const dayToIso = (day: string) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return zonedTime(y, m, d, 12 * 60).toISOString();
};
export const isoToDay = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" }) : "");

/** One client: the key, what they see, what Adam knows and what has happened. */
export function Client({ id }: { id: string }) {
  const { circle, act, busy, href, me } = useStudio();
  const { p, format } = useStudioWords();
  const person = circle.people.find((x) => x.id === id)!;
  const words = p.card;
  const now = new Date().toISOString();
  const [made, setMade] = useState<{ code: string; until: string }>();
  const key = keyState(circle, id, now);
  const others = sameContact(circle, person);
  const staff = person.roles.includes("assistant");
  const touch = person.id !== me?.id && (!staff || isOwner(me));

  async function newKey() {
    const code = newCode();
    if (await act({ do: "key", personId: id, key: { id: newId(), hash: await hashCode(code) } })) setMade({ code, until: new Date(Date.now() + KEY_DAYS * 86_400_000).toISOString() });
  }
  return (
    <>
      <p className={css.up}>
        <a href={href("kunder")} className="quiet">
          {words.back}
        </a>
      </p>
      <div className={css.stackTight}>
        <h1 tabIndex={-1}>{person.name}</h1>
        <p>
          {[...new Set(person.roles)].map((r) => p.roles[r]).join(", ")}
          {person.phone && (
            <>
              , <a href={`tel:${person.phone.replace(/[^\d+]/g, "")}`}>{person.phone}</a>
            </>
          )}
          {person.email && (
            <>
              , <a href={`mailto:${person.email}`}>{person.email}</a>
            </>
          )}
        </p>
        <p className="soft">
          {person.seenAt ? p.clients.seen(format.date(new Date(person.seenAt))) : p.clients.never}. {p.clients.key[key.state]}. {person.marketingAt ? words.marketing : words.noMarketing}.
        </p>
        {others.length > 0 && (
          <p className="soft">
            {words.same(others.map((o) => o.name).join(", "))}:{" "}
            {others.map((o) => (
              <a key={o.id} href={href(`kund-${o.id}`)}>
                {o.name}
              </a>
            ))}
          </p>
        )}
      </div>
      <Ties person={person} />
      {person.state !== "active" && (
        <p className={css.warn} role="status">
          {person.state === "leaving" ? words.removed : words.paused}
        </p>
      )}
      {touch && (
        <div className={css.choices}>
          {person.state === "leaving" ? (
            isOwner(me) && (
              <button type="button" className="action" disabled={busy} onClick={() => act({ do: "state", id, state: "active" })}>
                {words.undo}
              </button>
            )
          ) : (
            <>
              {person.state === "active" && (
                <button type="button" className={css.second} disabled={busy} onClick={newKey}>
                  {words.newKey}
                </button>
              )}
              <button type="button" className={css.second} disabled={busy} onClick={() => act({ do: "state", id, state: person.state === "active" ? "paused" : "active" })}>
                {person.state === "active" ? words.pause : words.resume}
              </button>
              {isOwner(me) && (
                <button type="button" className={css.second} disabled={busy} onClick={() => act({ do: "state", id, state: "leaving" })}>
                  {words.remove}
                </button>
              )}
            </>
          )}
        </div>
      )}
      {made && <Share person={person} {...made} />}
      <div className={css.form}>
        {!staff && <Room id={id} />}
        <Notes id={id} />
        <Visits person={person} />
        <Questions id={id} />
        {touch && <Details person={person} />}
      </div>
    </>
  );
}

/** What a client has with Adam beyond the search for a home: a sale, a presentation, a book. */
function Ties({ person }: { person: Person }) {
  const { circle, href, may } = useStudio();
  const { m, say } = useStudioWords();
  const homes = useHomes();
  if (person.roles.includes("assistant") || !may("clients")) return null;
  const digits = (x?: string) => x?.replace(/\D/g, "").replace(/^(46|0)/, "");
  const asked = circle.applications.find((a) => a.via && (a.contact.toLowerCase() === person.email || (!!person.phone && digits(a.contact) === digits(person.phone))));
  const via = asked && circle.people.find((x) => x.tip === asked.via);
  const sells = person.homes.filter((h) => h.as === "seller");
  const intakes = circle.intakes.filter((i) => i.personId === person.id);
  const books = circle.books.filter((b) => b.personId === person.id);
  return (
    <div className={css.stackTight}>
      {via && <p>{m.card.via(via.name)}.</p>}
      {person.book && !books.length && <p>{m.card.book}.</p>}
      {books.map((b) => {
        const done = circle.bookEvents.filter((e) => e.bookId === b.id).sort((x, y) => y.on.localeCompare(x.on));
        return (
          <details key={b.id}>
            <summary>
              {m.card.bookShared}: {b.address}
            </summary>
            <p className="soft">{[b.area && say.agentPage.areaNames[b.area], b.rooms && say.facts.roomCount(String(b.rooms)), b.livingArea && `${b.livingArea} m²`, b.builtYear].filter(Boolean).join(", ")}</p>
            <ul>
              {done.map((e) => (
                <li key={e.id}>
                  {e.on.slice(0, 4)}: {e.what}
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      {may("homes") && sells.map((h) => (
        <a key={h.id} href={href(`salj-${h.id}`)} className="quiet">
          {m.card.sale}: {homes.address(h.id)}
        </a>
      ))}
      {intakes.length > 0 && (
        <div className={css.people}>
          <IntakeList of={person.id} />
        </div>
      )}
      {person.state === "active" && (
        <a href={href("intag-nytt")} className="quiet" onClick={() => void (handed.present = { person })}>
          {m.intake.make}
        </a>
      )}
    </div>
  );
}

function Notes({ id }: { id: string }) {
  const { circle, act, busy } = useStudio();
  const { t, p } = useStudioWords();
  const words = p.card;
  const card = circle.cards.find((c) => c.id === id);
  const told = (c?: ClientCard) => ({ wishes: c?.wishes ?? "", note: c?.note ?? "", what: c?.next?.what ?? "", on: isoToDay(c?.next?.on) });
  const [form, setForm] = useState(() => told(card));
  const same = JSON.stringify(form) === JSON.stringify(told(card));
  const change = (next: Partial<typeof form>) => setForm({ ...form, ...next });
  const save = (next = form) => act({ do: "card", card: { id, ...(next.wishes.trim() ? { wishes: next.wishes.trim() } : {}), ...(next.note.trim() ? { note: next.note.trim() } : {}), ...(next.what.trim() ? { next: { what: next.what.trim(), ...(next.on ? { on: dayToIso(next.on) } : {}) } } : {}) } });
  return (
    <details className={css.section} open>
      <summary>
        <h2>{words.notes}</h2>
        <span className="soft">{words.notesText}</span>
      </summary>
      <form
        className={css.sheetForm}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label={words.wishes} rows={2} value={form.wishes} onChange={(wishes) => change({ wishes })} />
        <Field label={words.note} rows={3} value={form.note} onChange={(note) => change({ note })} />
        <div className={css.row}>
          <Field label={words.next} max={300} value={form.what} onChange={(what) => change({ what })} />
          <Field label={words.on} type="date" value={form.on} onChange={(on) => change({ on })} />
          {card?.next && (
            <button
              type="button"
              className={css.small}
              disabled={busy}
              onClick={() => {
                const done = { ...form, what: "", on: "" };
                setForm(done);
                void save(done);
              }}
            >
              {words.nextDone}
            </button>
          )}
        </div>
        {!same && (
          <button type="submit" className={css.second} disabled={busy}>
            {t.save}
          </button>
        )}
      </form>
    </details>
  );
}

function Room({ id }: { id: string }) {
  const { circle, act, busy } = useStudio();
  const { t, p } = useStudioWords();
  const homes = useHomes();
  const words = p.card;
  const kept: ClientRoom = circle.rooms.find((r) => r.id === id) ?? { id, homes: [] };
  const [room, setRoom] = useState(kept);
  const same = JSON.stringify(room) === JSON.stringify(kept);
  const put = (home: string, next: Partial<ClientRoom["homes"][number]>) => setRoom({ ...room, homes: room.homes.map((h) => (h.id === home ? { ...h, ...next } : h)) });
  const left = homes.all.filter((r) => r.state === "open" && !room.homes.some((h) => h.id === r.stored.listing.id));
  const hero = (home: string) => homes.all.find((r) => r.stored.listing.id === home)?.home.hero;
  async function save() {
    const tidy: ClientRoom = { id, ...(room.greeting?.trim() ? { greeting: room.greeting.trim() } : {}), homes: room.homes.map(({ comment, voice, ...h }) => ({ ...h, ...(comment?.trim() ? { comment: comment.trim() } : {}), ...(voice ? { voice } : {}) })) };
    if (await act({ do: "room", room: tidy })) setRoom(tidy);
  }
  // What came back from saving has its own order of things, so the form follows it when nothing has been changed since.
  const [seen, setSeen] = useState(kept);
  if (seen !== kept && JSON.stringify(seen) !== JSON.stringify(kept)) {
    setSeen(kept);
    setRoom(kept);
  }
  return (
    <details className={css.section} open>
      <summary>
        <h2>{words.room}</h2>
        <span className="soft">{words.roomText}</span>
      </summary>
      <div className={css.sheetForm}>
        <Field label={words.greeting} rows={2} value={room.greeting ?? ""} onChange={(greeting) => setRoom({ ...room, greeting })} />
        <ul className={css.roomHomes}>
          {room.homes.map((h) => (
            <li key={h.id}>
              <Thumb id={hero(h.id)} sizes="12rem" />
              <div>
                <h3>{homes.address(h.id)}</h3>
                <Field label={words.comment(homes.address(h.id))} rows={2} value={h.comment ?? ""} onChange={(comment) => put(h.id, { comment })} />
                <Recorder client={id} voice={h.voice} onChange={(voice) => put(h.id, { voice })} />
                <button type="button" className={css.small} onClick={() => setRoom({ ...room, homes: room.homes.filter((x) => x !== h) })}>
                  {words.dropHome}
                  <span className="sr">: {homes.address(h.id)}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
        {left.length > 0 && <Choice label={words.addHome} value="" options={[["", words.choose], ...left.map((r) => [r.stored.listing.id, r.home.address] as const)]} onChange={(home) => home && setRoom({ ...room, homes: [...room.homes, { id: home, addedAt: new Date().toISOString() }] })} />}
        {!same && (
          <button type="button" className="action" disabled={busy} onClick={save}>
            {t.save}
          </button>
        )}
      </div>
    </details>
  );
}

function Visits({ person }: { person: Person }) {
  const { circle, href } = useStudio();
  const { p, format } = useStudioWords();
  const homes = useHomes();
  const words = p.card;
  const visits = circle.visits.filter((v) => v.personId === person.id && !v.cancelledAt).sort((a, b) => (b.start ?? b.createdAt).localeCompare(a.start ?? a.createdAt));
  return (
    <details className={css.section} open={visits.length > 0}>
      <summary>
        <h2>{words.visits}</h2>
        <span className="soft">{visits.length || ""}</span>
      </summary>
      {!visits.length && <p className="soft">{words.visitsNone}</p>}
      <ul className={css.lines}>
        {visits.map((v) => {
          const at = v.checkedInAt ?? v.start ?? v.createdAt;
          const note = circle.observations.find((o) => o.id === v.id);
          const said = circle.feedback.find((f) => f.id === v.id);
          return (
            <li key={v.id}>
              <div>
                <a href={href(`visning-${v.listingId}.${isoToDay(v.start ?? at)}`)}>
                  <strong>{homes.address(v.listingId)}</strong>
                </a>
                <p className="soft">{(v.checkedInAt ? words.visited : words.signed)(format.date(new Date(at)))}</p>
                {said && (
                  <p>
                    {p.mode.said(p.mode.interests[said.interest].toLowerCase())}
                    {said.text && `. ${said.text}`}
                  </p>
                )}
                {note?.note && <p>{note.note}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Questions({ id }: { id: string }) {
  const { circle } = useStudio();
  const { p, format } = useStudioWords();
  const homes = useHomes();
  const asked = circle.questions.filter((q) => q.personId === id).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <details className={css.section} open={asked.some((q) => !q.answeredAt)}>
      <summary>
        <h2>{p.card.questions}</h2>
        <span className="soft">{asked.length || ""}</span>
      </summary>
      {!asked.length && <p className="soft">{p.card.questionsNone}</p>}
      <ul className={css.lines}>
        {asked.map((q) => (
          <li key={q.id}>
            <div className={css.stackTight}>
              <p className="soft">{[format.date(new Date(q.at)), homes.address(q.listingId)].filter(Boolean).join(", ")}</p>
              <p>{q.text}</p>
              {q.answer ? <p className={css.said}>{q.answer}</p> : <Answer question={q} />}
              <SentTalk question={q} />
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** What the client and the portal said to each other, up to the moment it was sent. The database gives Adam no more than that. */
function SentTalk({ question: q }: { question: ClientQuestion }) {
  const { circle } = useStudio();
  const { p } = useStudioWords();
  const talk = circle.talks.find((x) => x.personId === q.personId && x.sharedAt === q.at);
  if (!talk) return null;
  return (
    <details>
      <summary>{p.card.talk}</summary>
      <ul className={css.lines}>
        {talk.turns
          .filter((x) => x.at <= talk.sharedAt!)
          .map((x) => (
            <li key={x.id}>
              <div className={css.stackTight}>
                <p>
                  <strong>{x.question}</strong>
                </p>
                <p className="soft">{x.answer.text.replace(/\s*\[\d+\]/g, "")}</p>
              </div>
            </li>
          ))}
      </ul>
    </details>
  );
}

function Details({ person }: { person: Person }) {
  const { act, busy, me } = useStudio();
  const { t, p } = useStudioWords();
  const homes = useHomes();
  const words = p.card;
  const start = { name: person.name, email: person.email ?? "", phone: person.phone ?? "", language: person.language, roles: person.roles, homes: person.homes, parts: person.parts ?? [] };
  const [told, setTold] = useState(start);
  const [wrong, setWrong] = useState<{ name?: string; email?: string; phone?: string }>({});
  const form = useRef<HTMLFormElement>(null);
  const same = JSON.stringify(told) === JSON.stringify(start);
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong({}));
  const flip = <T,>(list: T[], one: T) => (list.includes(one) ? list.filter((x) => x !== one) : [...list, one]);
  const left = homes.all.filter((r) => !told.homes.some((h) => h.id === r.stored.listing.id));
  const roles: Role[] = ["member", "seller", "viewing", "resident", ...(isOwner(me) ? (["assistant"] as const) : [])];
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const [name, email, phone] = [told.name.trim(), told.email.trim(), told.phone.trim()];
    const bad = { ...(name ? {} : { name: p.invite.wrong.name }), ...(email && !EMAIL.test(email) ? { email: p.invite.wrong.email } : {}), ...(phone && !isPhone(phone) ? { phone: p.invite.wrong.phone } : {}) };
    setWrong(bad);
    if (Object.keys(bad).length) return void requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    await act({ do: "person", id: person.id, contact: { name, ...(email ? { email } : {}), ...(phone ? { phone } : {}), language: told.language }, roles: told.roles, homes: told.homes, ...(told.roles.includes("assistant") ? { parts: told.parts } : {}) });
  }
  return (
    <details className={css.section}>
      <summary>
        <h2>{words.details}</h2>
      </summary>
      <form ref={form} className={css.sheetForm} onSubmit={save} noValidate>
        <div className={css.facts}>
          <Field label={p.invite.name} value={told.name} max={120} error={wrong.name} onChange={(name) => change({ name })} />
          <Field label={p.invite.email} type="email" value={told.email} max={200} error={wrong.email} onChange={(email) => change({ email })} />
          <Field label={p.invite.phone} type="tel" value={told.phone} max={40} error={wrong.phone} onChange={(phone) => change({ phone })} />
          <Choice label={p.invite.language} value={told.language} options={[["sv", "Svenska"], ["en", "English"]]} onChange={(v) => change({ language: v as "sv" | "en" })} />
        </div>
        <fieldset className={css.options}>
          <legend>{p.invite.as}</legend>
          {roles.map((r) => (
            <Tick key={r} label={p.roles[r]} on={told.roles.includes(r)} onChange={() => change({ roles: flip(told.roles, r) })} />
          ))}
        </fieldset>
        {told.roles.includes("assistant") && (
          <fieldset className={css.options}>
            <legend>{p.invite.can}</legend>
            {STAFF_PARTS.map((x) => (
              <Tick key={x} label={p.parts[x]} on={told.parts.includes(x)} onChange={() => change({ parts: flip(told.parts, x) })} />
            ))}
          </fieldset>
        )}
        <div className={css.stackTight}>
          <h3>{words.homes}</h3>
          <ul className={css.lines}>
            {told.homes.map((h) => (
              <li key={`${h.id}${h.as}`} className={css.row}>
                <Choice label={homes.address(h.id)} value={h.as} options={(["viewing", "seller", "buyer"] as const).map((x) => [x, words.homeAs[x]] as const)} onChange={(as) => change({ homes: told.homes.map((x) => (x === h ? { ...h, as: as as HomeLink["as"] } : x)) })} />
                <button type="button" className={css.small} onClick={() => change({ homes: told.homes.filter((x) => x !== h) })}>
                  {t.remove}
                  <span className="sr">: {homes.address(h.id)}</span>
                </button>
              </li>
            ))}
          </ul>
          {left.length > 0 && <Choice label={words.openHome} value="" options={[["", words.choose], ...left.map((r) => [r.stored.listing.id, r.home.address] as const)]} onChange={(home) => home && change({ homes: [...told.homes, { id: home, as: "viewing" }] })} />}
        </div>
        {!same && (
          <button type="submit" className={css.second} disabled={busy}>
            {t.save}
          </button>
        )}
      </form>
    </details>
  );
}
