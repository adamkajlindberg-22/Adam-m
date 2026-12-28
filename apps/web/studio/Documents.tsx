"use client";
import { useId } from "react";
import { ACCESS_LEVELS, usualAccess, type DocumentAccess, type DocumentKind, type ListingDocument } from "@ljuset/domain";
import { useStudio, useStudioWords } from "./context";
import type { SectionProps } from "./HomeEditor";
import { Choice } from "./people/common";
import { Chooser } from "./Pictures";
import css from "./Studio.module.css";

export function Documents({ fromSource, open, edit, onEdit }: SectionProps & { fromSource: ListingDocument[]; open: boolean }) {
  const { upload, busy } = useStudio();
  const { t, p } = useStudioWords();
  const words = t.home.documents;
  const id = useId();
  const own = edit.documents ?? [];
  const put = (doc: string, next: Partial<ListingDocument>) => onEdit({ ...edit, documents: own.map((d) => (d.id === doc ? { ...d, ...next } : d)) });
  async function add(files: File[]) {
    const kept = await upload(files, "document");
    const today = new Date().toISOString();
    const made = kept.map(({ id: doc }, i): ListingDocument => ({ id: doc, name: files[i]!.name.replace(/\.pdf$/i, "").replace(/_/g, " ").slice(0, 300), kind: "other", url: "", access: "viewing-guest", changedAt: today }));
    if (made.length) onEdit({ ...edit, documents: [...own, ...made] });
  }
  const levels = ACCESS_LEVELS.map((x) => [x, p.access.levels[x]] as const);
  /** Written down only where Adam wants something else than what is usual for the kind. */
  const allow = (d: ListingDocument, access: DocumentAccess) => {
    const { [d.id]: _old, ...rest } = edit.access ?? {};
    const next = access === usualAccess(d) ? rest : { ...rest, [d.id]: access };
    const { access: _a, ...kept } = edit;
    onEdit(Object.keys(next).length ? { ...kept, access: next } : kept);
  };
  return (
    <details id="documents" className={css.section} open={open}>
      <summary>
        <h2>{t.home.sections.documents}</h2>
        <span className="soft">{fromSource.length + own.length || ""}</span>
      </summary>
      <div className={css.adders}>
        <Chooser label={words.add} accept="application/pdf" multiple disabled={busy} onFiles={add} />
      </div>
      <p className="soft">{fromSource.length + own.length ? p.access.text : words.none}</p>
      <ul className={css.lines}>
        {fromSource.map((d) => (
          <li key={d.id}>
            <span>
              {d.name} <span className="soft">{t.fromSource}</span>
            </span>
            <div className={css.access}>
              <Choice label={p.access.label} value={edit.access?.[d.id] ?? usualAccess(d)} options={levels} onChange={(v) => allow(d, v as DocumentAccess)} />
            </div>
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
            <Choice label={p.access.label} value={d.access} options={levels} onChange={(v) => put(d.id, { access: v as DocumentAccess })} />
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
