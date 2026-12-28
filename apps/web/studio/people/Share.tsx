"use client";
import { useMemo, useState } from "react";
import type { Person } from "@ljuset/domain";
import { encode } from "uqr";
import { useStudio, useStudioWords } from "../context";
import css from "../Studio.module.css";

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
