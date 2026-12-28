"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CHECKS, type Check, type Diary, type Interest, type Visit } from "@ljuset/domain";
import { useMe } from "./me";
import { useClientWords } from "./words";
import css from "./Client.module.css";

/** The pass for a home the client stands in: what to look at, notes and pictures of their own, and a word to Adam. */
export function Pass({ visit }: { visit: Visit }) {
  const { t, format } = useClientWords();
  const { circle, gateway, send, run, error } = useMe();
  const id = useId();
  const kept = circle.diaries.find((d) => d.id === visit.id);
  const [diary, setDiary] = useState<Omit<Diary, "id" | "personId">>({ notes: kept?.notes ?? "", checks: kept?.checks ?? [], pictures: kept?.pictures ?? [] });
  const [state, setState] = useState<"" | "saving" | "saved" | "failed">("");
  const [adding, setAdding] = useState(false);
  const latest = useRef(diary);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const sent = latest.current;
    setState("saving");
    const ok = await send({ do: "diary", visitId: visit.id, ...sent });
    if (latest.current === sent) setState(ok ? "saved" : "failed");
  }, [send, visit.id]);
  /** Written down while the client looks around. Nobody stands in a kitchen looking for a save button. */
  const change = (next: Partial<typeof diary>, now = false) => {
    latest.current = { ...latest.current, ...next };
    setDiary(latest.current);
    clearTimeout(timer.current);
    if (now) void save();
    else timer.current = setTimeout(save, 900);
  };
  useEffect(() => {
    const leave = () => document.visibilityState === "hidden" && timer.current && void save();
    document.addEventListener("visibilitychange", leave);
    return () => {
      document.removeEventListener("visibilitychange", leave);
      if (timer.current) void save();
    };
  }, [save]);

  async function add(files: File[]) {
    setAdding(true);
    for (const file of files) {
      const one = await run(() => gateway.addPicture(file));
      if (!one) break;
      change({ pictures: [...latest.current.pictures, one] }, true);
    }
    setAdding(false);
  }
  const toggle = (c: Check) => change({ checks: diary.checks.includes(c) ? diary.checks.filter((x) => x !== c) : [...diary.checks, c] }, true);

  return (
    <section id="visningspass" className={css.pass} data-light="night">
      <header>
        <h2>{t.pass.title}</h2>
        <p className="soft">
          {t.pass.checkedIn(`${format.date(new Date(visit.checkedInAt!))} ${format.time(new Date(visit.checkedInAt!))}`)}. {t.pass.text}
        </p>
      </header>
      <div className={css.passParts}>
        <fieldset className={css.checks}>
          <legend>
            {t.pass.checks} <span className="soft">{t.pass.done(diary.checks.length, CHECKS.length)}</span>
          </legend>
          {CHECKS.map((c) => (
            <label key={c}>
              <input type="checkbox" checked={diary.checks.includes(c)} onChange={() => toggle(c)} />
              <span>{t.pass.check[c]}</span>
            </label>
          ))}
        </fieldset>
        <div className={css.notes}>
          <div className={css.field}>
            <label htmlFor={id}>{t.pass.notes}</label>
            <textarea id={id} rows={6} maxLength={10_000} placeholder={t.pass.notesHint} value={diary.notes} onChange={(e) => change({ notes: e.target.value })} onBlur={() => timer.current && void save()} />
          </div>
          <p className={state === "failed" ? css.error : "soft"} role="status">
            {state === "failed" ? t.account.failed : state ? t.pass[state] : ""}
          </p>
          <div className={css.mine}>
            <h3>{t.pass.pictures}</h3>
            {diary.pictures.length > 0 && (
              <ul>
                {diary.pictures.map((p, i) => (
                  <li key={p.file}>
                    <img src={gateway.file(p.file)} width={p.width} height={p.height} alt={t.pass.picture(i + 1)} loading="lazy" />
                    <button type="button" className={css.small} onClick={() => change({ pictures: diary.pictures.filter((x) => x !== p) }, true)}>
                      {t.pass.removePicture}
                      <span className="sr"> {i + 1}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <label className={css.chooser} data-disabled={adding || undefined}>
              {adding ? t.pass.adding : t.pass.addPictures}
              <input type="file" accept="image/*" multiple disabled={adding} onChange={(e) => (void add([...(e.target.files ?? [])]), (e.target.value = ""))} />
            </label>
            {(error === "file" || error === "large") && (
              <p className={css.error} role="alert">
                {t.account.failed}
              </p>
            )}
          </div>
        </div>
        <Tell visit={visit} />
      </div>
    </section>
  );
}

function Tell({ visit }: { visit: Visit }) {
  const { t } = useClientWords();
  const { circle, send, busy } = useMe();
  const id = useId();
  const told = circle.feedback.find((f) => f.id === visit.id);
  const [interest, setInterest] = useState<Interest | undefined>(told?.interest);
  const [text, setText] = useState(told?.text ?? "");
  const [open, setOpen] = useState(!told);
  return (
    <form
      className={css.tell}
      onSubmit={async (e) => {
        e.preventDefault();
        if (interest && (await send({ do: "feedback", visitId: visit.id, interest, ...(text.trim() ? { text: text.trim() } : {}) }))) setOpen(false);
      }}
    >
      <h3>{t.pass.feedback}</h3>
      {!open ? (
        <>
          <p role="status">
            {t.pass.sent} {interest && `${t.pass.interest[interest]}.`}
          </p>
          <button type="button" className={css.second} onClick={() => setOpen(true)}>
            {t.pass.changeAnswer}
          </button>
        </>
      ) : (
        <>
          <p className="soft">{t.pass.feedbackText}</p>
          <fieldset className={css.interest}>
            <legend className="sr">{t.pass.feedback}</legend>
            {(["yes", "maybe", "no"] as const).map((x) => (
              <label key={x}>
                <input type="radio" name={`${id}-interest`} required checked={interest === x} onChange={() => setInterest(x)} />
                <span>{t.pass.interest[x]}</span>
              </label>
            ))}
          </fieldset>
          <div className={css.field}>
            <label htmlFor={id}>{t.pass.say}</label>
            <textarea id={id} rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <button type="submit" className="action" disabled={busy || !interest}>
            {t.pass.send}
          </button>
        </>
      )}
    </form>
  );
}
