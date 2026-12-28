"use client";
import { useId, useRef, useState } from "react";
import { testLeadGateway, validateLead, type LeadErrors, type LeadKind, type LeadResult } from "@ljuset/domain";
import { chooseKind, useChosenKind } from "@/lib/lead-kind";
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
  const [result, setResult] = useState<LeadResult>();
  const [sending, setSending] = useState(false);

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
    };
    const found = validateLead(lead);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      form.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setSending(true);
    setResult(await testLeadGateway.submit(lead));
    setSending(false);
    requestAnimationFrame(() => done.current?.focus());
  }

  if (result) {
    const words = result.status === "delivered" ? say.form.delivered : say.form.notSent;
    return (
      <div className={css.done}>
        <h3 ref={done} tabIndex={-1}>
          {words.title}
        </h3>
        <p className="lead">{words.text}</p>
      </div>
    );
  }

  const field = (name: "name" | "contact", label: string, autoComplete: string) => (
    <div className={css.field}>
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <input
        id={`${id}-${name}`}
        name={name}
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
      {field("name", say.form.name, "name")}
      {field("contact", say.form.contact, "email")}
      <div className={css.field}>
        <label htmlFor={`${id}-message`}>{say.form.message}</label>
        <textarea id={`${id}-message`} name="message" rows={3} />
      </div>
      <label className={css.check}>
        <input type="checkbox" name="marketing" />
        <span>
          {say.form.marketing}
          <small>{say.form.marketingNote}</small>
        </span>
      </label>
      <button type="submit" className={kind === "valuation" && calendarUrl ? css.second : "action"} disabled={sending}>
        {say.form.submit[kind]}
      </button>
    </form>
  );
}
