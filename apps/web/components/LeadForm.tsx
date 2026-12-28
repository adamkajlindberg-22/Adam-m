"use client";
import { useEffect, useId, useRef, useState } from "react";
import { newId, validateLead, type LeadErrors, type LeadKind } from "@ljuset/domain";
import { useMe } from "@/client/me";
import { chooseKind, useChosenKind } from "@/lib/lead-kind";
import { tipFrom } from "@/lib/tip";
import { useWords } from "@/lib/words";
import css from "./LeadForm.module.css";

interface Props {
  kinds: LeadKind[];
  listingId?: string;
  /** Adam's real calendar, offered first for valuations. */
  calendarUrl?: string;
}

export function LeadForm({ kinds, listingId, calendarUrl }: Props) {
  const { say } = useWords();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const chosen = useChosenKind();
  const kind = chosen && kinds.includes(chosen) ? chosen : kinds[0]!;
  const [errors, setErrors] = useState<LeadErrors>({});
  const [result, setResult] = useState<"delivered" | "not-sent">();
  const [problem, setProblem] = useState<"wait" | "failed">();
  const [sending, setSending] = useState(false);
  const { person, gateway, send: tell } = useMe();
  useEffect(() => void tipFrom(location.search), []);
  /** Someone signed in asks from their own room, where the answer comes too. */
  const own = !!person && !!listingId;

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const lead = {
      kind,
      name: String(data.get("name") ?? ""),
      contact: String(data.get("contact") ?? ""),
      message: String(data.get("message") ?? "") || undefined,
      marketingConsent: data.get("marketing") === "on",
      listingId,
      via: tipFrom(),
    };
    setProblem(undefined);
    if (own) {
      const text = lead.message?.trim() || say.form.kinds[kind];
      setSending(true);
      const ok = await tell({ do: "ask", id: newId(), kind: kind === "viewing" ? "viewing" : "question", text, listingId });
      setSending(false);
      if (!ok) return setProblem("failed");
      setResult("delivered");
      return void requestAnimationFrame(() => done.current?.focus());
    }
    const found = validateLead(lead);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      form.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setSending(true);
    const sent = await gateway.sendForm(lead).catch(() => "failed" as const);
    setSending(false);
    if (sent === "wait" || sent === "failed") return setProblem(sent);
    setResult(sent);
    requestAnimationFrame(() => done.current?.focus());
  }

  if (result) {
    const words = result === "delivered" ? say.form.delivered : say.form.notSent;
    return (
      <div className={css.done}>
        <h3 ref={done} tabIndex={-1}>
          {words.title}
        </h3>
        <p className="lead">{words.text}</p>
      </div>
    );
  }

  const known = { name: person?.name, contact: person?.email ?? person?.phone };
  const field = (name: "name" | "contact", label: string, autoComplete: string) => (
    <div className={css.field}>
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <input
        id={`${id}-${name}`}
        name={name}
        key={known[name]}
        defaultValue={known[name]}
        autoComplete={autoComplete}
        aria-invalid={!!errors[name]}
        aria-describedby={errors[name] ? `${id}-${name}-error` : undefined}
        onInput={() => errors[name] && setErrors({ ...errors, [name]: undefined })}
      />
      {errors[name] && (
        <p id={`${id}-${name}-error`} className={css.error}>
          {say.form.errors[name][errors[name]]}
        </p>
      )}
    </div>
  );

  return (
    <form ref={form} className={css.form} onSubmit={send} noValidate>
      {kinds.length > 1 && (
        <fieldset className={css.kinds}>
          <legend className="sr">{say.form.choose}</legend>
          {kinds.map((k) => (
            <label key={k}>
              <input type="radio" name="kind" value={k} checked={k === kind} onChange={() => chooseKind(k)} />
              <span>{say.form.kinds[k]}</span>
            </label>
          ))}
        </fieldset>
      )}
      {kind === "valuation" && calendarUrl && (
        <p className={css.calendar}>
          <a className="action" href={calendarUrl} target="_blank" rel="noopener noreferrer">
            {say.form.calendar}
          </a>
          <span className="soft">{say.form.calendarNote}</span>
        </p>
      )}
      {!own && field("name", say.form.name, "name")}
      {!own && field("contact", say.form.contact, "email")}
      <div className={css.field}>
        <label htmlFor={`${id}-message`}>{say.form.message}</label>
        <textarea id={`${id}-message`} name="message" rows={3} />
      </div>
      {!person && (
        <label className={css.check}>
          <input type="checkbox" name="marketing" />
          <span>
            {say.form.marketing}
            <small>{say.form.marketingNote}</small>
          </span>
        </label>
      )}
      {problem && (
        <p className={css.error} role="alert">
          {say.form[problem]}
        </p>
      )}
      <button type="submit" className={kind === "valuation" && calendarUrl ? css.second : "action"} disabled={sending}>
        {say.form.submit[kind]}
      </button>
    </form>
  );
}
