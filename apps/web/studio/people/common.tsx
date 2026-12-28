"use client";
import { useId, useMemo, useState } from "react";
import { records, type HomeRecord, type Person } from "@ljuset/domain";
import { encode } from "uqr";
import { useTick } from "@/lib/hooks";
import { useStudio, useStudioWords } from "../context";
import css from "../Studio.module.css";

/** Every home that can be shown to someone, with those that are out for everyone first. */
export function useHomes(): { all: HomeRecord[]; address: (id?: string) => string } {
  const { library } = useStudio();
  return useMemo(() => {
    const all = records(library).filter((r) => r.state === "open" || r.state === "draft").sort((a, b) => Number(b.state === "open") - Number(a.state === "open") || a.home.address.localeCompare(b.home.address, "sv"));
    const names = new Map(records(library).map((r) => [r.stored.listing.id, r.home.address || r.stored.listing.address]));
    return { all, address: (id?: string) => (id && names.get(id)) || "" };
  }, [library]);
}

/** Shown until Mäklarringen's yes stands in the rules. */
export function WaitForYes() {
  const { circle, href } = useStudio();
  const { p } = useStudioWords();
  if (circle.rules.approvedAt) return null;
  return (
    <aside className={css.warn}>
      <h2>{p.waitForYes.title}</h2>
      <p>{p.waitForYes.text}</p>
      <a href={href("regler")} className="quiet">
        {p.waitForYes.go}
      </a>
    </aside>
  );
}

/** Always dark on white, whatever the light: a camera has to read it. */
export function Qr({ text, label, className }: { text: string; label: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const { data, size: n } = encode(text, { ecc: "M", border: 3 });
    let d = "";
    data.forEach((row, y) => row.forEach((dark, x) => dark && (d += `M${x} ${y}h1v1h-1z`)));
    return { size: n, path: d };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className={className} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#10201C" />
    </svg>
  );
}

/** The key, ready to be sent the way Adam likes. The portal itself sends nothing yet. */
export function Share({ person, code, until }: { person: Pick<Person, "name" | "email" | "phone" | "language">; code: string; until: string }) {
  const { p, format } = useStudioWords();
  const { gateway } = useStudio();
  const url = gateway.keyUrl(code, person.language);
  const [copied, setCopied] = useState(false);
  const date = format.date(new Date(until));
  const text = p.share.message(person.name.split(" ")[0]!, url, date);
  const canShare = typeof navigator !== "undefined" && !!navigator.share && !process.env.NEXT_PUBLIC_PREVIEW;
  return (
    <div className={css.share}>
      <Qr text={url} label={p.share.qr} className={css.qr} />
      <div>
        <p className={css.url}>{url}</p>
        <p className="soft">
          {p.share.valid(date)} {p.share.once}
        </p>
        <div className={css.choices}>
          {canShare && (
            <button type="button" className="action" onClick={() => void navigator.share({ text }).catch(() => {})}>
              {p.share.send}
            </button>
          )}
          <a href={`sms:${person.phone?.replace(/[^\d+]/g, "") ?? ""}?&body=${encodeURIComponent(text)}`} className={css.second}>
            {p.share.sms}
          </a>
          <a href={`mailto:${person.email ?? ""}?subject=${encodeURIComponent(p.share.subject)}&body=${encodeURIComponent(text)}`} className={css.second}>
            {p.share.mail}
          </a>
          <button type="button" className={css.second} onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => {})}>
            {copied ? p.share.copied : p.share.copy}
          </button>
          {gateway.tryKey && (
            <button type="button" className={css.second} onClick={() => gateway.tryKey!(code, person.language)}>
              {p.share.tryIt}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  rows?: number;
  type?: string;
  autoComplete?: string;
  max?: number;
  min?: string;
  most?: string;
}
export function Field({ label, value, onChange, hint, error, rows, type = "text", autoComplete = "off", max = 4000, min, most }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  const shared = { id, value, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return (
    <div className={css.field}>
      <label htmlFor={id}>{label}</label>
      {rows ? <textarea rows={rows} maxLength={max} {...shared} /> : <input type={type} autoComplete={autoComplete} maxLength={type === "date" || type === "number" ? undefined : max} min={min} max={most} {...shared} />}
      {note && (
        <p id={`${id}-note`} className={error ? css.error : "soft"}>
          {note}
        </p>
      )}
    </div>
  );
}
export function Choice({ label, value, onChange, options, error }: { label: string; value: string; onChange: (value: string) => void; options: (readonly [string, string])[]; error?: string }) {
  const id = useId();
  return (
    <div className={css.field}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} aria-invalid={!!error} aria-describedby={error && `${id}-note`} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-note`} className={css.error}>
          {error}
        </p>
      )}
    </div>
  );
}
/** Where the tick itself is what saves, `onChange` returns the saving. */
export function Tick({ label, on, onChange, small }: { label: string; on: boolean; onChange: (on: boolean) => Promise<unknown> | void; small?: string }) {
  const [shown, put] = useTick(on, onChange);
  return (
    <label className={css.check}>
      <input type="checkbox" checked={shown} onChange={(e) => put(e.target.checked)} />
      <span>
        {label}
        {small && <small className="soft"> {small}</small>}
      </span>
    </label>
  );
}
