"use client";
import { useState } from "react";
import type { Rules as Kept } from "@ljuset/domain";
import { useStudio, useStudioWords } from "../context";
import { dayToIso, isoToDay } from "./Client";
import { Field, Tick } from "./common";
import css from "../Studio.module.css";

const KINDS = ["viewing", "client", "book", "application"] as const;

/** What Adam and Mäklarringen have decided. Empty until they have. */
export function Rules() {
  const { circle, act, busy } = useStudio();
  const { p } = useStudioWords();
  const words = p.rules;
  const { approvedAt, preview, keep, ai, morning } = circle.rules;
  const start = { approved: isoToDay(approvedAt), on: !!preview, days: String(preview?.days ?? ""), monthly: ai ? String(ai.monthly) : "", keep: Object.fromEntries(KINDS.map((k) => [k, String(keep?.[k] ?? "")])) as Record<(typeof KINDS)[number], string> };
  const [told, setTold] = useState(start);
  const [wrong, setWrong] = useState<"days" | "monthly">();
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong(undefined));
  const days = Number(told.days);
  const monthly = Number(told.monthly.replace(/\s/g, ""));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (told.on && !(Number.isInteger(days) && days >= 1 && days <= 60)) return setWrong("days");
    if (told.monthly.trim() && !(Number.isInteger(monthly) && monthly >= 0 && monthly <= 1e6)) return setWrong("monthly");
    const months = Object.fromEntries(KINDS.flatMap((k) => (Number(told.keep[k]) >= 1 ? [[k, Math.min(120, Math.round(Number(told.keep[k])))]] : [])));
    const rules: Kept = { ...(told.approved ? { approvedAt: dayToIso(told.approved) } : {}), ...(told.on ? { preview: { days } } : {}), ...(Object.keys(months).length ? { keep: months } : {}), ...(monthly > 0 ? { ai: { monthly } } : {}), ...(morning ? { morning } : {}) };
    await act({ do: "rules", rules });
  }
  return (
    <>
      <h1 tabIndex={-1}>{words.title}</h1>
      <p className="lead">{words.text}</p>
      <form className={css.rules} onSubmit={save} noValidate>
        <section>
          <h2>{words.approved}</h2>
          <Field label={words.approvedOn} type="date" value={told.approved} onChange={(approved) => change({ approved })} />
        </section>
        <section>
          <h2>{words.preview}</h2>
          <p>{words.previewText}</p>
          <Tick label={words.previewOn} on={told.on} onChange={(on) => change({ on })} />
          {told.on && <Field label={words.days} type="number" min="1" most="60" value={told.days} error={wrong === "days" ? words.daysHint : undefined} hint={words.daysHint} onChange={(v) => change({ days: v })} />}
        </section>
        <section>
          <h2>{words.keep}</h2>
          <p>{words.keepText}</p>
          <div className={css.facts}>
            {KINDS.map((k) => (
              <Field key={k} label={words.keepKinds[k]} type="number" min="1" most="120" value={told.keep[k]} onChange={(v) => change({ keep: { ...told.keep, [k]: v } })} />
            ))}
          </div>
        </section>
        <section>
          <h2>{p.budget.title}</h2>
          <p>{p.budget.text}</p>
          <Field label={p.budget.monthly} value={told.monthly} max={9} error={wrong === "monthly" ? p.budget.wrong : undefined} onChange={(v) => change({ monthly: v })} />
        </section>
        <button type="submit" className="action" disabled={busy}>
          {words.save}
        </button>
      </form>
    </>
  );
}
