"use client";
import { useId, useState, type ReactNode } from "react";
import { editFact, factOf, factSpec, readFact, records, tasksOf, writeFact, type HomeRecord, type Task } from "@ljuset/domain";
import { TodayBand } from "./mandates/Today";
import { DeskItem, keyOfTask } from "./people/Desk";
import { HomesAtHand, QuickStart } from "./Start";
import { deskOf } from "./Studio";
import { Thumb } from "./Thumb";
import { useStudio, useStudioWords } from "./context";
import { SourceLine } from "./Log";
import { answerTexts } from "@ljuset/i18n/answers";
import css from "./Studio.module.css";

/** Everything only Adam can settle, home by home, with the answer right beside the question. */
export function Tasks() {
  const studio = useStudio();
  const { library, href, may } = studio;
  const { t, p } = useStudioWords();
  const desk = deskOf(studio);
  const tasks = may("homes") ? tasksOf(library) : [];
  const homes = records(library).filter((r) => tasks.some((x) => x.id === r.stored.listing.id));
  return (
    <>
      <h1 tabIndex={-1}>{t.tasks.title(tasks.length + desk.length)}</h1>
      <QuickStart />
      {(may("clients") || may("viewings")) && <TodayBand />}
      {desk.length > 0 && (
        <section className={css.people}>
          <h2>{p.desk.title}</h2>
          <ul className={css.here}>
            {desk.map((x) => (
              <li key={keyOfTask(x)}>
                <DeskItem task={x} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {tasks.length + desk.length ? tasks.some((x) => x.kind === "question") && <p className="soft">{t.tasks.note}</p> : <p className="lead">{t.tasks.none}</p>}
      {homes.map((record) => {
        const { id, address } = record.stored.listing;
        return (
          <section key={id} className={css.group}>
            <a href={href(`hem-${id}`)} className={css.groupHome}>
              <Thumb id={record.home.hero} sizes="(min-width: 60rem) 20rem, 100vw" />
              <h2>{address}</h2>
            </a>
            <ul>
              {tasks
                .filter((x) => x.id === id)
                .map((task) => (
                  <li key={keyOf(task)}>
                    <TaskItem task={task} record={record} />
                  </li>
                ))}
            </ul>
          </section>
        );
      })}
      {may("homes") && <HomesAtHand />}
      {may("homes") && <SourceLine />}
    </>
  );
}
const keyOf = (task: Task) => `${task.kind}-${task.kind === "question" ? task.question.id : "field" in task ? task.field : ""}`;

export function TaskItem({ task, record }: { task: Task; record: HomeRecord }) {
  const { t, fact, format, locale } = useStudioWords();
  const { send, busy, href } = useStudio();
  const { outdated } = answerTexts(locale);
  const { edit } = record;
  const { listing } = record.stored;
  const save = (next: typeof edit) => void send({ do: "edit", edit: next });

  switch (task.kind) {
    case "held": {
      const name = t.facts[task.field]!;
      const others = (edit.hidden ?? []).filter((h) => h.field !== task.field);
      const mine = edit.hidden!.find((h) => h.field === task.field)!;
      return (
        <article className={css.task}>
          <h3>{t.tasks.held.title(name)}</h3>
          <p>
            {t.fromSource}: <strong>{fact(task.field, task.value)}</strong>. {task.reason[locale]}
          </p>
          <OneFact field={task.field} label={t.tasks.held.right} onSave={(value) => save(editFact(listing, edit, task.field, value))} />
          <p className={css.choices}>
            <button type="button" className={css.second} disabled={busy} onClick={() => save({ ...edit, hidden: others })}>
              {t.tasks.held.confirm(fact(task.field, task.value))}
            </button>
            <button type="button" className={css.second} disabled={busy} onClick={() => save({ ...edit, hidden: [...others, { ...mine, settled: true }] })}>
              {t.tasks.held.never}
            </button>
          </p>
          <p className="soft">{t.tasks.held.hidden}</p>
        </article>
      );
    }
    case "missing":
      return (
        <article className={css.task}>
          <h3>{t.tasks.missing.title}</h3>
          <p>{t.tasks.missing.text(format.date(new Date(task.since)))}</p>
          <p className={css.choices}>
            <button type="button" className={css.second} disabled={busy} onClick={() => save({ ...edit, afterSource: { as: "sold", since: task.since } })}>
              {t.tasks.missing.sold}
            </button>
            <button type="button" className={css.second} disabled={busy} onClick={() => save({ ...edit, afterSource: { as: "away", since: task.since } })}>
              {t.tasks.missing.away}
            </button>
          </p>
        </article>
      );
    case "changed":
      return (
        <article className={css.task}>
          <h3>{t.tasks.changed.title(t.facts[task.field]!)}</h3>
          <p>{t.tasks.changed.text}</p>
          <dl className={css.compare}>
            {(
              [
                [t.tasks.changed.yours, task.own],
                [t.tasks.changed.was, task.was],
                [t.tasks.changed.now, task.now],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{fact(task.field, value)}</dd>
              </div>
            ))}
          </dl>
          <p className={css.choices}>
            <button type="button" className={css.second} disabled={busy} onClick={() => save(editFact(listing, edit, task.field, task.own))}>
              {t.tasks.changed.keep}
            </button>
            <button type="button" className={css.second} disabled={busy} onClick={() => save(editFact(listing, edit, task.field, undefined))}>
              {t.tasks.changed.take}
            </button>
          </p>
        </article>
      );
    case "twin":
      return (
        <article className={css.task}>
          <h3>{t.tasks.twin.title}</h3>
          <p>{t.tasks.twin.text}</p>
          <button type="button" className={css.second} disabled={busy} onClick={() => save({ ...edit, visibility: "hidden" })}>
            {t.tasks.twin.hide}
          </button>
        </article>
      );
    case "versions":
      return (
        <article className={css.task}>
          <h3>{outdated.title}</h3>
          <p>{outdated.text}</p>
          <ul className={css.wishes}>
            {task.media.map((m) => (
              <li key={m}>
                <Thumb id={m} sizes="7.5rem" />
                <a href={href(`bild-${listing.id}.${m}`)} className="quiet">
                  {outdated.open}
                </a>
              </li>
            ))}
          </ul>
        </article>
      );
    case "pictures":
      return (
        <article className={css.task}>
          <h3>{t.tasks.pictures.title(task.count)}</h3>
          <p>{t.tasks.pictures.text}</p>
          <a href={href(`hem-${listing.id}`)} className={css.second}>
            {t.tasks.pictures.place}
          </a>
        </article>
      );
    case "question": {
      const done = (answer?: string) => ({ ...edit, questions: edit.questions!.map((q) => (q.id === task.question.id ? { ...q, answered: true, ...(answer ? { answer } : {}) } : q)) });
      const { field } = task.question;
      return (
        <article className={css.task}>
          <h3 className={css.asked}>{task.question[locale]}</h3>
          {task.question.media && (
            <div className={css.about}>
              {task.question.media.map((m) => (
                <Thumb key={m} id={m} sizes="16rem" />
              ))}
            </div>
          )}
          {field ? (
            <CorrectText key={field} now={writeFact(field, edit.set?.[field] ?? factOf(listing, field))} onSave={(text) => save(text === undefined ? done() : editFact(listing, done(), field, readFact(field, text)))} />
          ) : (
            <Answer onSave={(answer) => save(done(answer))}>
              <a href={href(`hem-${listing.id}${task.question.section ? `.${task.question.section}` : ""}`)} className="quiet">
                {task.question.section ? t.tasks.question.go[task.question.section] : t.open}
              </a>
            </Answer>
          )}
        </article>
      );
    }
  }
}

/** The words on the page, ready to be put right. */
function CorrectText({ now, onSave }: { now: string; onSave: (text?: string) => void }) {
  const { t } = useStudioWords();
  const { busy } = useStudio();
  const id = useId();
  const [text, setText] = useState(now);
  const changed = text.trim() !== now.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(changed ? text : undefined);
      }}
    >
      <div className={css.field}>
        <label htmlFor={id}>{t.tasks.question.now}</label>
        <textarea id={id} rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <p>
        <button type="submit" className={css.second} disabled={busy}>
          {changed ? t.tasks.question.saveText : t.tasks.question.right}
        </button>
      </p>
    </form>
  );
}

function Answer({ onSave, children }: { onSave: (answer: string) => void; children: ReactNode }) {
  const { t } = useStudioWords();
  const { busy } = useStudio();
  const id = useId();
  const [answer, setAnswer] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (answer.trim()) onSave(answer.trim());
      }}
    >
      <div className={css.field}>
        <label htmlFor={id}>{t.tasks.question.answer}</label>
        <textarea id={id} rows={2} maxLength={4000} required value={answer} onChange={(e) => setAnswer(e.target.value)} />
      </div>
      <p className={css.choices}>
        <button type="submit" className={css.second} disabled={busy}>
          {t.tasks.question.save}
        </button>
        {children}
      </p>
    </form>
  );
}

function OneFact({ field, label, onSave }: { field: Extract<Task, { kind: "held" }>["field"]; label: string; onSave: (value: ReturnType<typeof readFact>) => void }) {
  const { t } = useStudioWords();
  const { busy } = useStudio();
  const id = useId();
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  const { kind } = factSpec(field);
  const long = kind === "long" || kind === "lines" || kind === "paragraphs";
  const message = t.wrong[kind as keyof typeof t.wrong] ?? t.wrong.other;
  const props = { id, value: text, required: true, "aria-invalid": wrong, "aria-describedby": wrong ? `${id}-error` : undefined, onChange: (e: { target: { value: string } }) => (setText(e.target.value), setWrong(false)) };
  return (
    <form
      className={css.one}
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const value = readFact(field, text);
          if (value !== undefined) onSave(value);
        } catch {
          setWrong(true);
        }
      }}
    >
      <div className={css.field}>
        <label htmlFor={id}>
          {label}, {t.facts[field]!.toLowerCase()}
        </label>
        <span className={css.unit}>
          {long ? <textarea rows={3} {...props} /> : <input inputMode={kind === "text" ? undefined : "decimal"} autoComplete="off" {...props} />}
          {t.units[field] && <span>{t.units[field]}</span>}
        </span>
        {wrong && (
          <p id={`${id}-error`} className={css.error} role="alert">
            {message}
          </p>
        )}
      </div>
      <button type="submit" className={css.second} disabled={busy}>
        {t.save}
      </button>
    </form>
  );
}
