"use client";
import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { AREA_KEYS, improvementsOf, newId, pageOf, type AgentView, type AreaKey, type Book, type BookEvent, type OwnPicture, type Receipt, type ReceiptKind, type Reminder, type SaleRules } from "@ljuset/domain";
import { sellingTexts } from "@ljuset/i18n/selling";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { routes as base } from "@/lib/routes";
import { startSale } from "@/lib/sale-start";
import { useMe } from "../me";
import { useClientWords } from "../words";
import css from "../Client.module.css";
import own from "./Selling.module.css";

const KINDS: ReceiptKind[] = ["new", "repair", "none"];
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
/** "12 500,50" as someone writes it. */
const amountOf = (text: string) => Number(text.replace(/[^\d,.]/g, "").replace(",", ".")) || 0;
const useBookWords = () => {
  const words = useClientWords();
  return { ...words, b: sellingTexts(words.locale).book };
};

/** A home's life in one place. It belongs to whoever lives there, and Adam sees that it exists and nothing more. */
export function BookView({ agent, syncedAt, rules }: { agent?: AgentView; syncedAt?: string; rules: SaleRules }) {
  const { b } = useBookWords();
  const { person, circle } = useMe();
  const [picked, setPicked] = useState<string>();
  const [adding, setAdding] = useState(false);
  const id = useId();
  if (!person) return null;
  const book = circle.books.find((x) => x.id === picked) ?? circle.books[0];
  const start = !book || adding;
  return (
    <>
      <Header here={base.book} />
      <main id="innehall" className={css.room}>
        <div className={own.bookTop}>
          <h1>{b.title}</h1>
          {circle.books.length === 1 && !adding && (
            <p className={own.big} lang="sv">
              {book!.address}
            </p>
          )}
          <p className="lead">{b.lead}</p>
          <p className="soft">{b.mine}</p>
        </div>
        {circle.books.length > 1 && !adding && (
          <div className={own.which}>
            <div className={css.field}>
              <label htmlFor={id}>{b.choose}</label>
              <select id={id} value={book!.id} onChange={(e) => setPicked(e.target.value)}>
                {circle.books.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.address}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {start ? (
          <section className={css.part}>
            <h2>{b.start}</h2>
            <BookForm onDone={(made) => (setAdding(false), made && setPicked(made))} onCancel={book && (() => setAdding(false))} />
          </section>
        ) : (
          <Open key={book.id} book={book} rules={rules} onAnother={circle.books.length < 5 ? () => setAdding(true) : undefined} />
        )}
      </main>
      <Footer agent={agent} syncedAt={syncedAt} />
    </>
  );
}

function Open({ book, rules, onAnother }: { book: Book; rules: SaleRules; onAnother?: () => void }) {
  const { circle } = useMe();
  const receipts = circle.receipts.filter((r) => r.bookId === book.id);
  const events = circle.bookEvents.filter((e) => e.bookId === book.id);
  return (
    <>
      <Receipts book={book} receipts={receipts} events={events} rules={rules} />
      <Events book={book} events={events} receipts={receipts} />
      <Reminders book={book} />
      <Sell book={book} />
      <Settings book={book} onAnother={onAnother} />
    </>
  );
}

/* ---- Small things the forms share ---- */

function Text({ label, value, onChange, error, type = "text", mode, max = 200, rows }: { label: string; value: string; onChange: (v: string) => void; error?: string; type?: string; mode?: "numeric" | "decimal"; max?: number; rows?: number }) {
  const id = useId();
  const shared = { id, value, "aria-invalid": !!error, "aria-describedby": error ? `${id}-error` : undefined, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return (
    <div className={css.field}>
      <label htmlFor={id}>{label}</label>
      {rows ? <textarea rows={rows} maxLength={4000} {...shared} /> : <input type={type} inputMode={mode} autoComplete="off" maxLength={type === "date" ? undefined : max} {...shared} />}
      {error && (
        <p id={`${id}-error`} className={css.error}>
          {error}
        </p>
      )}
    </div>
  );
}
function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  const id = useId();
  return (
    <div className={css.field}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
/** A form that opens where the new thing will stand, with its first field ready to write in. */
function Sheet({ children, onSubmit, onCancel, busy, failed }: { children: ReactNode; onSubmit: () => void; onCancel?: () => void; busy: boolean; failed?: string }) {
  const { b } = useBookWords();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      className={own.sheet}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
        requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      }}
    >
      {children}
      {failed && (
        <p className={css.error} role="alert">
          {failed}
        </p>
      )}
      <p className={css.acts}>
        <button type="submit" className="action" disabled={busy}>
          {b.save}
        </button>
        {onCancel && (
          <button type="button" className={css.small} onClick={onCancel}>
            {b.cancel}
          </button>
        )}
      </p>
    </form>
  );
}

function BookForm({ book, onDone, onCancel }: { book?: Book; onDone: (id?: string) => void; onCancel?: () => void }) {
  const { b, say } = useBookWords();
  const { send, busy, error } = useMe();
  const [told, setTold] = useState({ address: book?.address ?? "", area: (book?.area ?? "") as AreaKey | "", rooms: String(book?.rooms ?? ""), livingArea: String(book?.livingArea ?? ""), builtYear: String(book?.builtYear ?? "") });
  const [wrong, setWrong] = useState(false);
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong(false));
  async function save() {
    if (!told.address.trim()) return setWrong(true);
    const { id = newId(), money } = book ?? {};
    const number = (key: "rooms" | "livingArea" | "builtYear", least: number, most: number) => {
      const n = amountOf(told[key]);
      return n >= least && n <= most ? { [key]: n } : {};
    };
    if (await send({ do: "book", book: { id, address: told.address.trim(), ...(told.area ? { area: told.area } : {}), ...number("rooms", 1, 30), ...number("livingArea", 1, 2000), ...number("builtYear", 1500, 2100), ...(money ? { money } : {}) } })) onDone(id);
  }
  return (
    <Sheet onSubmit={() => void save()} onCancel={onCancel} busy={busy} failed={error && b.failed}>
      <Text label={b.address} value={told.address} max={160} error={wrong ? b.wrong.address : undefined} onChange={(address) => change({ address })} />
      <div className={own.pair}>
        <Pick label={b.area} value={told.area} options={[["", b.areaOther], ...AREA_KEYS.map((k): [string, string] => [k, say.agentPage.areaNames[k]])]} onChange={(area) => change({ area: area as AreaKey | "" })} />
        <Text label={b.rooms} mode="decimal" value={told.rooms} max={4} onChange={(rooms) => change({ rooms })} />
        <Text label={b.livingArea} mode="decimal" value={told.livingArea} max={6} onChange={(livingArea) => change({ livingArea })} />
        <Text label={b.builtYear} mode="numeric" value={told.builtYear} max={4} onChange={(builtYear) => change({ builtYear })} />
      </div>
    </Sheet>
  );
}

/* ---- Receipts ---- */

function Receipts({ book, receipts, events, rules }: { book: Book; receipts: Receipt[]; events: BookEvent[]; rules: SaleRules }) {
  const { b, format, routes, locale } = useBookWords();
  const { gateway, run } = useMe();
  const [open, setOpen] = useState<string>();
  const year = Number(today().slice(0, 4));
  const { years, total } = improvementsOf(receipts, year, rules.leastImprovement);
  const ordered = receipts.toSorted((x, y) => y.on.localeCompare(x.on));
  const download = () => {
    const cell = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const rows = [b.listHead, ...ordered.map((r) => [r.on, r.what, b.kinds[r.kind].name, String(r.amount).replace(".", locale === "sv" ? "," : ".")])];
    // The first letter tells Excel that å, ä and ö are what they are.
    return run(() => gateway.save(`${book.address}.csv`, `\ufeff${rows.map((r) => r.map(cell).join(";")).join("\r\n")}`));
  };
  return (
    <section className={css.part}>
      <h2>{b.receipts}</h2>
      {open === "new" ? (
        <ReceiptForm book={book} events={events} onDone={() => setOpen(undefined)} />
      ) : (
        <p>
          <button type="button" className="action" onClick={() => setOpen("new")}>
            {b.addReceipt}
          </button>
        </p>
      )}
      {!receipts.length && open !== "new" && <p className="lead">{b.receiptsNone}</p>}
      {years.map((y) => (
        <div key={y.year} className={own.year}>
          <h3>{b.year(y.year, format.money(y.counted + y.outside))}</h3>
          <p className="soft">
            {[y.counted > 0 && (y.enough ? b.enough : b.notEnough(format.money(rules.leastImprovement - y.counted))), y.outside > 0 && b.outside(format.money(y.outside))].filter(Boolean).join(". ")}
          </p>
          <ul className={css.lines}>
            {ordered
              .filter((r) => Number(r.on.slice(0, 4)) === y.year)
              .map((r) =>
                open === r.id ? (
                  <li key={r.id}>
                    <ReceiptForm book={book} events={events} receipt={r} onDone={() => setOpen(undefined)} />
                  </li>
                ) : (
                  <li key={r.id}>
                    <div>
                      <p>
                        <strong>{r.what}</strong>
                        <br />
                        <span className="soft">
                          {format.dayOfYear(noon(r.on))}. {b.kinds[r.kind].name}
                        </span>
                      </p>
                    </div>
                    <p className={css.acts}>
                      <span>{format.money(r.amount)}</span>
                      {r.file && (
                        <a href={gateway.file(r.file.file)} target="_blank" rel="noopener noreferrer">
                          {b.openFile}
                          <span className="sr">: {r.what}</span>
                        </a>
                      )}
                      <button type="button" className={css.small} onClick={() => setOpen(r.id)}>
                        {b.change}
                        <span className="sr">: {r.what}</span>
                      </button>
                    </p>
                  </li>
                ),
              )}
          </ul>
        </div>
      ))}
      {receipts.length > 0 && (
        <div className={css.consent}>
          <h3>{b.sum(year)}</h3>
          <p className="lead">{total ? b.sumText(format.money(total)) : b.sumNone}</p>
          <p className="soft">
            {b.rule(format.money(rules.leastImprovement))}{" "}
            <a href={pageOf(rules.source)} target="_blank" rel="noopener noreferrer">
              {rules.source.publisher}
            </a>
            , {b.source(format.date(new Date(`${rules.source.checkedAt}T12:00:00Z`)))}.
          </p>
          <p className={css.acts}>
            <Link href={`${routes.calculators}#salja`} className={css.second} onClick={() => startSale({ bought: book.money?.bought, contributions: book.money?.contributions, loan: book.money?.loan, improvements: total })}>
              {b.calculate}
            </Link>
            <button type="button" className="quiet" onClick={() => void download()}>
              {b.list}
            </button>
          </p>
        </div>
      )}
    </section>
  );
}

function ReceiptForm({ book, events, receipt, onDone }: { book: Book; events: BookEvent[]; receipt?: Receipt; onDone: () => void }) {
  const { b } = useBookWords();
  const { send, run, gateway, busy, error } = useMe();
  const id = useId();
  const [told, setTold] = useState({ what: receipt?.what ?? "", amount: receipt ? String(receipt.amount).replace(".", ",") : "", on: receipt?.on ?? today(), kind: receipt?.kind ?? ("repair" as ReceiptKind), event: receipt?.eventId ?? "", file: receipt?.file });
  const [wrong, setWrong] = useState<{ what?: string; amount?: string; on?: string }>({});
  const [reading, setReading] = useState(false);
  const change = (next: Partial<typeof told>) => (setTold((x) => ({ ...x, ...next })), setWrong({}));
  async function take(file?: File) {
    if (!file) return;
    setReading(true);
    const kept = await run(() => gateway.addReceipt(file));
    if (kept) change({ file: kept });
    setReading(false);
  }
  async function save() {
    const amount = Math.round(amountOf(told.amount) * 100) / 100;
    const bad = { ...(told.what.trim() ? {} : { what: b.wrong.what }), ...(amount > 0 ? {} : { amount: b.wrong.amount }), ...(told.on ? {} : { on: b.wrong.on }) };
    setWrong(bad);
    if (Object.keys(bad).length) return;
    if (await send({ do: "receipt", receipt: { id: receipt?.id ?? newId(), bookId: book.id, what: told.what.trim(), amount, on: told.on, kind: told.kind, ...(told.event ? { eventId: told.event } : {}), ...(told.file ? { file: told.file } : {}) } })) onDone();
  }
  return (
    <Sheet onSubmit={() => void save()} onCancel={onDone} busy={busy || reading} failed={error && (error === "file" || error === "large" ? b.fileFailed : b.failed)}>
      <p className={css.acts}>
        <label className={css.chooser} data-disabled={reading || undefined}>
          {reading ? b.reading : told.file ? b.photoAgain : b.photo}
          <input type="file" accept="image/*,application/pdf" disabled={reading} onChange={(e) => (void take(e.target.files?.[0]), (e.target.value = ""))} />
        </label>
        <span role="status" className="soft">
          {told.file && !reading ? b.fileReady : ""}
        </span>
      </p>
      <Text label={b.what} value={told.what} error={wrong.what} onChange={(what) => change({ what })} />
      <div className={own.pair}>
        <Text label={b.amount} mode="decimal" value={told.amount} max={14} error={wrong.amount} onChange={(amount) => change({ amount })} />
        <Text label={b.on} type="date" value={told.on} error={wrong.on} onChange={(on) => change({ on })} />
      </div>
      <fieldset className={own.kinds}>
        <legend>{b.kind}</legend>
        {KINDS.map((k) => (
          <label key={k} className={css.check}>
            <input type="radio" name={`${id}-kind`} checked={told.kind === k} onChange={() => change({ kind: k })} />
            <span>
              {b.kinds[k].name}
              <small>{b.kinds[k].text}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {events.length > 0 && <Pick label={b.belongs} value={told.event} options={[["", b.belongsNone], ...events.map((e): [string, string] => [e.id, e.what])]} onChange={(event) => change({ event })} />}
      {receipt && (
        <p>
          <button type="button" className={css.small} disabled={busy} onClick={() => void send({ do: "drop-receipt", id: receipt.id }).then((ok) => ok && onDone())}>
            {b.remove}
          </button>
        </p>
      )}
    </Sheet>
  );
}

/* ---- What has been done ---- */

function Events({ book, events, receipts }: { book: Book; events: BookEvent[]; receipts: Receipt[] }) {
  const { b, format } = useBookWords();
  const { gateway } = useMe();
  const [open, setOpen] = useState<string>();
  return (
    <section className={css.part}>
      <h2>{b.events}</h2>
      {open === "new" ? (
        <EventForm book={book} onDone={() => setOpen(undefined)} />
      ) : (
        <p>
          <button type="button" className={css.second} onClick={() => setOpen("new")}>
            {b.addEvent}
          </button>
        </p>
      )}
      {!events.length && open !== "new" && <p className="soft">{b.eventsNone}</p>}
      {events.length > 0 && (
        <ul className={css.lines}>
          {events
            .toSorted((x, y) => y.on.localeCompare(x.on))
            .map((e) => {
              const paid = receipts.filter((r) => r.eventId === e.id);
              return (
                <li key={e.id}>
                  {open === e.id ? (
                    <EventForm book={book} event={e} onDone={() => setOpen(undefined)} />
                  ) : (
                    <div className={own.event}>
                      <h3>{e.what}</h3>
                      <p className="soft">{[format.date(noon(e.on)), e.by, paid.length > 0 && b.withReceipts(paid.length, format.money(paid.reduce((n, r) => n + r.amount, 0)))].filter(Boolean).join(", ")}</p>
                      {e.note && <p>{e.note}</p>}
                      {e.pictures.length > 0 && (
                        <ul className={own.pictures}>
                          {e.pictures.map((p, n) => (
                            <li key={p.file}>
                              <a href={gateway.file(p.file)} target="_blank" rel="noopener noreferrer">
                                <img src={gateway.file(p.file)} width={p.width} height={p.height} alt={b.picture(n + 1, e.what)} loading="lazy" />
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p>
                        <button type="button" className={css.small} onClick={() => setOpen(e.id)}>
                          {b.change}
                          <span className="sr">: {e.what}</span>
                        </button>
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
        </ul>
      )}
    </section>
  );
}

function EventForm({ book, event, onDone }: { book: Book; event?: BookEvent; onDone: () => void }) {
  const { b } = useBookWords();
  const { send, run, gateway, busy, error } = useMe();
  const [told, setTold] = useState({ what: event?.what ?? "", on: event?.on ?? today(), by: event?.by ?? "", note: event?.note ?? "" });
  const [pictures, setPictures] = useState<OwnPicture[]>(event?.pictures ?? []);
  const [wrong, setWrong] = useState<{ what?: string; on?: string }>({});
  const [adding, setAdding] = useState(false);
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong({}));
  async function add(files: File[]) {
    setAdding(true);
    for (const file of files.slice(0, 20 - pictures.length)) {
      const one = await run(() => gateway.addPicture(file));
      if (!one) break;
      setPictures((all) => [...all, one]);
    }
    setAdding(false);
  }
  async function save() {
    const bad = { ...(told.what.trim() ? {} : { what: b.wrong.what }), ...(told.on ? {} : { on: b.wrong.on }) };
    setWrong(bad);
    if (Object.keys(bad).length) return;
    if (await send({ do: "event", event: { id: event?.id ?? newId(), bookId: book.id, what: told.what.trim(), on: told.on, ...(told.by.trim() ? { by: told.by.trim() } : {}), ...(told.note.trim() ? { note: told.note.trim() } : {}), pictures } })) onDone();
  }
  return (
    <Sheet onSubmit={() => void save()} onCancel={onDone} busy={busy || adding} failed={error && (error === "file" || error === "large" ? b.fileFailed : b.failed)}>
      <Text label={b.what} value={told.what} error={wrong.what} onChange={(what) => change({ what })} />
      <div className={own.pair}>
        <Text label={b.on} type="date" value={told.on} error={wrong.on} onChange={(on) => change({ on })} />
        <Text label={b.by} value={told.by} onChange={(by) => change({ by })} />
      </div>
      <Text label={b.note} rows={3} value={told.note} onChange={(note) => change({ note })} />
      {pictures.length > 0 && (
        <ul className={own.pictures}>
          {pictures.map((p, n) => (
            <li key={p.file}>
              <img src={gateway.file(p.file)} width={p.width} height={p.height} alt={b.picture(n + 1, told.what)} />
              <button type="button" className={css.small} onClick={() => setPictures(pictures.filter((x) => x !== p))}>
                {b.remove}
                <span className="sr">: {b.picture(n + 1, told.what)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className={css.acts}>
        <label className={css.chooser} data-disabled={adding || undefined}>
          {adding ? b.adding : b.pictures}
          <input type="file" accept="image/*" multiple disabled={adding} onChange={(e) => (void add([...(e.target.files ?? [])]), (e.target.value = ""))} />
        </label>
        {event && (
          <button type="button" className={css.small} disabled={busy} onClick={() => void send({ do: "drop-event", id: event.id }).then((ok) => ok && onDone())}>
            {b.remove}
          </button>
        )}
      </p>
    </Sheet>
  );
}

/* ---- Reminders ---- */

function Reminders({ book }: { book: Book }) {
  const { b, format } = useBookWords();
  const { circle, send, busy } = useMe();
  const [open, setOpen] = useState<string>();
  const all = circle.reminders.filter((r) => r.bookId === book.id).sort((x, y) => x.on.localeCompare(y.on));
  const day = today();
  const ideas = b.ideas.filter(([what]) => !all.some((r) => r.what === what));
  const often = (r: Reminder) => b.often[r.every ?? 0] ?? b.often[12]!;
  return (
    <section className={css.part}>
      <h2>{b.reminders}</h2>
      {all.length > 0 ? (
        <ul className={css.lines}>
          {all.map((r) => (
            <li key={r.id}>
              {open === r.id ? (
                <ReminderForm book={book} reminder={r} onDone={() => setOpen(undefined)} />
              ) : (
                <>
                  <p>
                    <strong>{r.what}</strong>
                    <br />
                    <span className={r.on <= day ? own.due : "soft"}>{r.on <= day ? b.due : b.onDay(format.date(noon(r.on)))}</span>
                    <span className="soft">. {often(r)}</span>
                  </p>
                  <p className={css.acts}>
                    {r.on <= day && (
                      <button type="button" className={css.second} disabled={busy} onClick={() => void send({ do: "reminder-done", id: r.id })}>
                        {b.did}
                        <span className="sr">: {r.what}</span>
                      </button>
                    )}
                    <button type="button" className={css.small} onClick={() => setOpen(r.id)}>
                      {b.change}
                      <span className="sr">: {r.what}</span>
                    </button>
                  </p>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="soft">{b.remindersNone}</p>
      )}
      {ideas.length > 0 && (
        <div className={own.suggest}>
          <h3>{b.suggestions}</h3>
          <ul>
            {ideas.map(([what, every]) => (
              <li key={what}>
                <button type="button" className={css.second} disabled={busy} onClick={() => void send({ do: "reminder", reminder: { id: newId(), bookId: book.id, what, on: day, every } })}>
                  {what}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {open === "new" ? (
        <ReminderForm book={book} onDone={() => setOpen(undefined)} />
      ) : (
        <p>
          <button type="button" className="quiet" onClick={() => setOpen("new")}>
            {b.addReminder}
          </button>
        </p>
      )}
    </section>
  );
}

function ReminderForm({ book, reminder, onDone }: { book: Book; reminder?: Reminder; onDone: () => void }) {
  const { b } = useBookWords();
  const { send, busy, error } = useMe();
  const [told, setTold] = useState({ what: reminder?.what ?? "", on: reminder?.on ?? today(), every: String(reminder?.every ?? 0) });
  const [wrong, setWrong] = useState<{ what?: string; on?: string }>({});
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong({}));
  async function save() {
    const bad = { ...(told.what.trim() ? {} : { what: b.wrong.what }), ...(told.on ? {} : { on: b.wrong.on }) };
    setWrong(bad);
    if (Object.keys(bad).length) return;
    if (await send({ do: "reminder", reminder: { id: reminder?.id ?? newId(), bookId: book.id, what: told.what.trim(), on: told.on, ...(told.every !== "0" ? { every: Number(told.every) } : {}) } })) onDone();
  }
  return (
    <Sheet onSubmit={() => void save()} onCancel={onDone} busy={busy} failed={error && b.failed}>
      <Text label={b.what} value={told.what} error={wrong.what} onChange={(what) => change({ what })} />
      <div className={own.pair}>
        <Text label={b.on} type="date" value={told.on} error={wrong.on} onChange={(on) => change({ on })} />
        <Pick label={b.every} value={told.every} options={Object.entries(b.often)} onChange={(every) => change({ every })} />
      </div>
      {reminder && (
        <p>
          <button type="button" className={css.small} disabled={busy} onClick={() => void send({ do: "drop-reminder", id: reminder.id }).then((ok) => ok && onDone())}>
            {b.remove}
          </button>
        </p>
      )}
    </Sheet>
  );
}

/* ---- Selling, and what the book is about ---- */

function Sell({ book }: { book: Book }) {
  const { b } = useBookWords();
  const { circle, send, busy } = useMe();
  const asked = b.sellAsk(book.address);
  const sent = circle.questions.some((q) => q.kind === "valuation" && !q.answeredAt && q.text.includes(book.address));
  return (
    <section className={own.sell} data-light="night">
      <h2>{b.sell}</h2>
      <p className="lead" role="status">
        {sent ? b.sellSent : b.sellText}
      </p>
      {!sent && (
        <button type="button" className="action" disabled={busy} onClick={() => void send({ do: "ask", id: newId(), kind: "valuation", text: asked })}>
          {b.sellGo}
        </button>
      )}
    </section>
  );
}

function Settings({ book, onAnother }: { book: Book; onAnother?: () => void }) {
  const { b, format } = useBookWords();
  const { send, busy, error } = useMe();
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  const { money: m = {} } = book;
  const text = (n?: number) => (n ? format.number(n) : "");
  const [told, setTold] = useState({ bought: text(m.bought), boughtOn: m.boughtOn ?? "", contributions: text(m.contributions), loan: text(m.loan) });
  const [saved, setSaved] = useState(told);
  const change = (next: Partial<typeof told>) => setTold({ ...told, ...next });
  async function saveMoney() {
    const { personId: _p, createdAt: _c, sharedAt: _s, money: _m, ...rest } = book;
    const sums = Object.fromEntries((["bought", "contributions", "loan"] as const).flatMap((k) => (amountOf(told[k]) ? [[k, Math.min(1e9, amountOf(told[k]))]] : [])));
    const money = { ...sums, ...(told.boughtOn ? { boughtOn: told.boughtOn } : {}) };
    if (await send({ do: "book", book: { ...rest, ...(Object.keys(money).length ? { money } : {}) } })) setSaved(told);
  }
  return (
    <section className={css.part}>
      <h2>{b.settings}</h2>
      {editing ? (
        <BookForm book={book} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />
      ) : (
        <p>
          <button type="button" className="quiet" onClick={() => setEditing(true)}>
            {b.edit}
          </button>
        </p>
      )}
      <details className={own.money}>
        <summary>
          <h3>{b.money}</h3>
        </summary>
        <p className="soft">{b.moneyText}</p>
        <form
          className={own.sheet}
          onSubmit={(e) => {
            e.preventDefault();
            void saveMoney();
          }}
        >
          <div className={own.pair}>
            <Text label={b.bought} mode="numeric" value={told.bought} max={14} onChange={(bought) => change({ bought })} />
            <Text label={b.boughtOn} type="date" value={told.boughtOn} onChange={(boughtOn) => change({ boughtOn })} />
            <Text label={b.contributions} mode="numeric" value={told.contributions} max={14} onChange={(contributions) => change({ contributions })} />
            <Text label={b.loan} mode="numeric" value={told.loan} max={14} onChange={(loan) => change({ loan })} />
          </div>
          {JSON.stringify(told) !== JSON.stringify(saved) && (
            <button type="submit" className={css.second} disabled={busy}>
              {b.save}
            </button>
          )}
        </form>
      </details>
      <label className={css.check}>
        <input type="checkbox" checked={!!book.sharedAt} disabled={busy} onChange={(e) => void send({ do: "share-book", id: book.id, yes: e.target.checked })} />
        <span>
          {b.share}
          <small>
            {b.shareText} {book.sharedAt && `${b.shared(format.date(new Date(book.sharedAt)))}.`}
          </small>
        </span>
      </label>
      {error && (
        <p className={css.error} role="alert">
          {b.failed}
        </p>
      )}
      <p className={css.acts}>
        {onAnother && (
          <button type="button" className={css.small} onClick={() => (onAnother(), scrollTo(0, 0))}>
            {b.another}
          </button>
        )}
        {!sure && (
          <button type="button" className={css.small} onClick={() => setSure(true)}>
            {b.drop}
          </button>
        )}
      </p>
      {sure && (
        <div className={css.sure}>
          <p role="alert">{b.dropSure(book.address)}</p>
          <p className={css.acts}>
            <button type="button" className={css.second} disabled={busy} onClick={() => void send({ do: "drop-book", id: book.id })}>
              {b.dropYes}
            </button>
            <button type="button" className={css.small} onClick={() => setSure(false)}>
              {b.dropNo}
            </button>
          </p>
        </div>
      )}
    </section>
  );
}
