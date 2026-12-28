"use client";
import { useState } from "react";
import { inPlanOrder, likenessOf, newId, records, saleNumbers, sellersOf, textApprovalOf, textToAsk, type HomeRecord, type SaleStep, type TextAnswer } from "@ljuset/domain";
import { sellingTexts } from "@ljuset/i18n/selling";
import { useTick } from "@/lib/hooks";
import { useStudio, useStudioWords } from "../context";
import { Choice, Field } from "../people/common";
import css from "../Studio.module.css";
import own from "./Mandates.module.css";

/** What the seller of one home sees and hears, and where Adam decides it. */
export function SaleDesk({ id }: { id: string }) {
  const { circle, library, href, may } = useStudio();
  const { m, format } = useStudioWords();
  const w = m.sale;
  const record = records(library).find((r) => r.stored.listing.id === id)!;
  const { home } = record;
  const sellers = sellersOf(circle, id);
  const counted = saleNumbers(circle, id, likenessOf({ ...home, roomCount: home.rooms }));
  const views = circle.sales.find((s) => s.id === id)?.views;
  const quiet = !counted.buyers && !counted.saved && !counted.questions && !counted.days.length && !views?.all;
  return (
    <>
      <p className={css.up}>
        <a href={href(`hem-${id}`)} className="quiet">
          {home.address || record.stored.listing.address}
        </a>
      </p>
      <div className={css.stackTight}>
        <h1 tabIndex={-1}>{w.title(home.address || record.stored.listing.address)}</h1>
        {sellers.length ? (
          <p>
            {w.sellers}:{" "}
            {sellers.map((s, n) => (
              <span key={s.id}>
                {n > 0 && ", "}
                <a href={href(`kund-${s.id}`)}>{s.name}</a>
              </span>
            ))}
          </p>
        ) : (
          <p className={css.choices}>
            {w.noSeller}{" "}
            {may("clients") && (
              <a href={href("bjud-in")} className="quiet">
                {w.invite}
              </a>
            )}
          </p>
        )}
        <p className="soft">{w.sees}</p>
      </div>

      <section className={css.people}>
        <h2>{w.interest}</h2>
        {quiet ? (
          <p className="soft">{w.interestNone}</p>
        ) : (
          <ul className={css.lines}>
            <li>{w.buyers(counted.buyers)}</li>
            {views && <li>{w.views(views.all, views.week)}</li>}
            <li>{w.saved(counted.saved)}</li>
            <li>{w.questions(counted.questions)}</li>
            {counted.days.map((d) => (
              <li key={d.day}>
                <a href={href(`visning-${id}.${d.day}`)}>{w.day(format.dayOfYear(new Date(`${d.day}T12:00:00Z`)), d.signed, d.came)}</a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Write id={id} days={counted.days.map((d) => d.day)} />
      <Plan id={id} />
      <TextApproval record={record} />
    </>
  );
}

function Write({ id, days }: { id: string; days: string[] }) {
  const { circle, act, busy } = useStudio();
  const { m, format, moment } = useStudioWords();
  const w = m.sale;
  const [text, setText] = useState("");
  const [day, setDay] = useState("");
  const name = (d: string) => w.aboutDay(format.dayOfYear(new Date(`${d}T12:00:00Z`)));
  const written = circle.updates.filter((u) => u.listingId === id).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <section className={css.people}>
      <h2>{w.write}</h2>
      <p className="soft">{w.writeText}</p>
      <form
        className={css.sheetForm}
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void act({ do: "update", update: { id: newId(), listingId: id, text: text.trim(), ...(day ? { day } : {}) } }).then((ok) => ok && (setText(""), setDay("")));
        }}
      >
        <Field label={w.message} rows={4} value={text} onChange={setText} />
        {days.length > 0 && <Choice label={w.about} value={day} options={[["", w.aboutNone], ...days.toReversed().map((d) => [d, name(d)] as const)]} onChange={setDay} />}
        <button type="submit" className="action" disabled={busy || !text.trim()}>
          {w.send}
        </button>
      </form>
      {written.length > 0 && (
        <>
          <h3>{w.written}</h3>
          <ul className={css.lines}>
            {written.map((u) => (
              <li key={u.id}>
                <div className={css.stackTight}>
                  <p className="soft">{[moment(u.at), u.day && name(u.day)].filter(Boolean).join(", ")}</p>
                  <p className={css.said}>{u.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Plan({ id }: { id: string }) {
  const { circle, act, busy } = useStudio();
  const { m, format, locale } = useStudioWords();
  const w = m.sale;
  const [open, setOpen] = useState<string>();
  const steps = circle.steps.filter((s) => s.listingId === id).sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || inPlanOrder(a, b));
  const seller = circle.people.find((p) => p.homes.some((h) => h.id === id && h.as === "seller"));
  const put = ({ createdAt: _c, ...step }: SaleStep, next: Partial<SaleStep>) => {
    const { doneAt, ...rest } = { ...step, ...next };
    return act({ do: "steps", steps: [{ ...rest, ...(doneAt ? { doneAt } : {}) }] });
  };
  return (
    <section className={css.people}>
      <h2>{w.steps}</h2>
      {!steps.length && (
        <>
          <p>{w.stepsNone}</p>
          <p>
            <button type="button" className={css.second} disabled={busy} onClick={() => void act({ do: "steps", steps: sellingTexts(seller?.language ?? locale).steps.sale.map(([what, who]) => ({ id: newId(), listingId: id, what, who })) })}>
              {w.stepsUsual}
            </button>
          </p>
        </>
      )}
      {steps.length > 0 && (
        <ul className={`${css.lines} ${own.steps}`}>
          {steps.map((s) =>
            open === s.id ? (
              <li key={s.id}>
                <StepForm id={id} step={s} onDone={() => setOpen(undefined)} />
              </li>
            ) : (
              <li key={s.id}>
                <StepTick step={s} onChange={(done) => put(s, { doneAt: done ? new Date().toISOString() : undefined })} />
                <span className={css.choices}>
                  <button type="button" className={css.small} onClick={() => setOpen(s.id)}>
                    {w.change}
                    <span className="sr">: {s.what}</span>
                  </button>
                  <button type="button" className={css.small} disabled={busy} aria-label={w.remove(s.what)} onClick={() => void act({ do: "drop-step", id: s.id })}>
                    {w.remove(s.what).split(":")[0]}
                  </button>
                </span>
              </li>
            ),
          )}
        </ul>
      )}
      {open === "new" ? (
        <StepForm id={id} onDone={() => setOpen(undefined)} />
      ) : (
        <p>
          <button type="button" className="quiet" onClick={() => setOpen("new")}>
            {w.another}
          </button>
        </p>
      )}
    </section>
  );
}

function StepTick({ step: s, onChange }: { step: SaleStep; onChange: (done: boolean) => Promise<unknown> }) {
  const { m, format } = useStudioWords();
  const w = m.sale;
  const [on, put] = useTick(!!s.doneAt, onChange);
  return (
    <label className={css.check}>
      <input type="checkbox" checked={on} aria-label={w.tick(s.what)} onChange={(e) => put(e.target.checked)} />
      <span>
        {s.what}
        <small className="soft">
          {[s.who === "adam" ? w.whoAdam : w.whoSeller, s.doneAt ? w.done(format.date(new Date(s.doneAt))) : s.on && `${w.on.toLowerCase()} ${format.date(new Date(`${s.on}T12:00:00Z`))}`].filter(Boolean).join(", ")}
        </small>
      </span>
    </label>
  );
}

function StepForm({ id, step, onDone }: { id: string; step?: SaleStep; onDone: () => void }) {
  const { act, busy } = useStudio();
  const { m } = useStudioWords();
  const w = m.sale;
  const [told, setTold] = useState({ what: step?.what ?? "", who: step?.who ?? ("adam" as SaleStep["who"]), on: step?.on ?? "" });
  return (
    <form
      className={own.stepForm}
      onSubmit={(e) => {
        e.preventDefault();
        if (told.what.trim()) void act({ do: "steps", steps: [{ id: step?.id ?? newId(), listingId: id, what: told.what.trim(), who: told.who, ...(told.on ? { on: told.on } : {}), ...(step?.doneAt ? { doneAt: step.doneAt } : {}) }] }).then((ok) => ok && onDone());
      }}
    >
      <Field label={w.what} value={told.what} max={300} onChange={(what) => setTold({ ...told, what })} />
      <Choice label={w.who} value={told.who} options={[["adam", w.whoAdam], ["seller", w.whoSeller]]} onChange={(who) => setTold({ ...told, who: who as SaleStep["who"] })} />
      <Field label={w.on} type="date" value={told.on} onChange={(on) => setTold({ ...told, on })} />
      <button type="submit" className={css.second} disabled={busy || !told.what.trim()}>
        {step ? w.keep : w.add}
      </button>
    </form>
  );
}

/** Where the seller's yes to the words stands, and the way to ask for it. */
function TextApproval({ record }: { record: HomeRecord }) {
  const { circle, act, busy, href } = useStudio();
  const { m, format } = useStudioWords();
  const w = m.sale.text;
  const { id } = record.stored.listing;
  const words = textToAsk(record.home);
  const now = textApprovalOf(circle, id, words);
  const on = (iso: string) => format.date(new Date(iso));
  const empty = !words.headline && !words.description.length;
  const settled = now && !now.changed && now.answer?.says !== "changes";
  return (
    <section className={css.people}>
      <h2>{w.title}</h2>
      <p>{!now ? (empty ? w.empty : w.none) : now.answer ? w[now.answer.says](now.answer.name, on(now.answer.at)) : w.waiting(on(now.request.at))}</p>
      {now?.answer?.note && <p className={css.said}>{now.answer.note}</p>}
      {now?.changed && <p>{w.changed}</p>}
      <p className={css.choices}>
        {!empty && !settled && sellersOf(circle, id).length > 0 && (
          <button type="button" className={css.second} disabled={busy} onClick={() => void act({ do: "ask-text", id: newId(), listingId: id, words })}>
            {now ? w.askAgain : w.ask}
          </button>
        )}
        <a href={href(`text-${id}`)} className="quiet">
          {w.open}
        </a>
      </p>
      <p className="soft">
        {w.pictures} <a href={href(`hem-${id}.approval`)}>{record.home.address}</a>
      </p>
    </section>
  );
}

/** An answer about the words that Adam has not taken care of. */
export function TextAnswered({ listingId, answer }: { listingId: string; answer: TextAnswer }) {
  const { library, drafts, send, busy, href } = useStudio();
  const { m } = useStudioWords();
  const w = m.sale.text;
  const edit = library.edits.find((e) => e.id === listingId) ?? { id: listingId };
  const settle = () => {
    const draft = drafts.get(listingId);
    if (draft) drafts.set(listingId, { ...draft, edit: { ...draft.edit, seenText: answer.id } });
    void send({ do: "edit", edit: { ...edit, seenText: answer.id } });
  };
  return (
    <>
      {answer.note && <p className={css.said}>{answer.note}</p>}
      <p className={css.choices}>
        {answer.says === "changes" && (
          <a href={href(`text-${listingId}`)} className={css.second}>
            {w.open}
          </a>
        )}
        <button type="button" className={css.second} disabled={busy} onClick={settle}>
          {w.seen}
        </button>
      </p>
    </>
  );
}
