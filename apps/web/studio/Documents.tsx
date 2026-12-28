"use client";
import { useId } from "react";
import type { DocumentKind, ListingDocument } from "@ljuset/domain";
import { useStudio, useStudioWords } from "./context";
import type { SectionProps } from "./HomeEditor";
import { Chooser } from "./Pictures";
import css from "./Studio.module.css";

export function Documents({ fromSource, open, edit, onEdit }: SectionProps & { fromSource: ListingDocument[]; open: boolean }) {
  const { upload, busy } = useStudio();
  const { t } = useStudioWords();
  const words = t.home.documents;
  const id = useId();
  const own = edit.documents ?? [];
  const put = (doc: string, next: Partial<ListingDocument>) => onEdit({ ...edit, documents: own.map((d) => (d.id === doc ? { ...d, ...next } : d)) });
  async function add(files: File[]) {
    const kept = await upload(files, "document");
    const today = new Date().toISOString();
    const made = kept.map(({ id: doc }, i): ListingDocument => ({ id: doc, name: files[i]!.name.replace(/\.pdf$/i, "").replace(/_/g, " ").slice(0, 300), kind: "other", url: "", access: "public", changedAt: today }));
    if (made.length) onEdit({ ...edit, documents: [...own, ...made] });
  }
  return (
    <details id="documents" className={css.section} open={open}>
      <summary>
        <h2>{t.home.sections.documents}</h2>
        <span className="soft">{fromSource.length + own.length || ""}</span>
      </summary>
      <div className={css.adders}>
        <Chooser label={words.add} accept="application/pdf" multiple disabled={busy} onFiles={add} />
      </div>
      <p className="soft">{fromSource.length + own.length ? words.open : words.none}</p>
      <ul className={css.lines}>
        {fromSource.map((d) => (
          <li key={d.id}>
            <span>{d.name}</span>
            <span className="soft">{t.fromSource}</span>
          </li>
        ))}
        {own.map((d) => (
          <li key={d.id} className={css.row}>
            <div className={css.field}>
              <label htmlFor={`${id}-${d.id}`}>{words.name}</label>
              <input id={`${id}-${d.id}`} value={d.name} maxLength={300} onChange={(e) => put(d.id, { name: e.target.value })} />
            </div>
            <div className={css.field}>
              <label htmlFor={`${id}-${d.id}-kind`}>{words.kind}</label>
              <select id={`${id}-${d.id}-kind`} value={d.kind} onChange={(e) => put(d.id, { kind: e.target.value as DocumentKind })}>
                {Object.entries(words.kinds).map(([k, name]) => (
                  <option key={k} value={k}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className={css.small} onClick={() => onEdit({ ...edit, documents: own.filter((x) => x !== d) })}>
              {t.remove}
              <span className="sr">: {d.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
