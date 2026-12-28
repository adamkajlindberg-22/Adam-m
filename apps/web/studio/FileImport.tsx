"use client";
import { useId, useState } from "react";
import { decodeFile, factsOf, FILE_COLUMNS, OWN, readHomesFile, records, type FileResult, type StudioCommand } from "@ljuset/domain";
import { useStudio, useStudioWords } from "./context";
import { Chooser } from "./Pictures";
import css from "./Studio.module.css";

const plain = (s: unknown) => String(s ?? "").trim().toLocaleLowerCase("sv");

/** Several homes at once. What the file says is shown before anything is added. */
export function FileImport() {
  const { library, send, busy, href } = useStudio();
  const { t } = useStudioWords();
  const id = useId();
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState(0);
  const own = records(library).filter((r) => r.source === OWN);
  const twin = (address: unknown) => own.find((r) => plain(r.stored.listing.address) === plain(address));
  const found: FileResult | undefined = text.trim() ? readHomesFile(text) : undefined;
  const good = found?.rows.filter((r) => r.facts.address) ?? [];

  async function add() {
    const commands = good.map(({ facts }): StudioCommand => {
      const old = twin(facts.address);
      const homeId = old?.stored.listing.id ?? `EGEN-${crypto.randomUUID()}`;
      return { do: "own", id: homeId, facts: { ...(old && factsOf(old.stored.listing)), ...facts }, edit: old?.edit ?? { id: homeId } };
    });
    if (await send(...commands)) {
      setDone(commands.length);
      setText("");
    }
  }
  return (
    <>
      <p className={css.up}>
        <a href={href("bostader")} className="quiet">
          {t.back}
        </a>
      </p>
      <h1 tabIndex={-1}>{t.file.title}</h1>
      <p className="lead">{t.file.text}</p>
      <div className={css.adders}>
        <button
          type="button"
          className={css.second}
          onClick={async () => {
            await navigator.clipboard.writeText(FILE_COLUMNS.join("\t")).catch(() => {});
            setCopied(true);
          }}
        >
          {t.file.copy}
        </button>
        <Chooser label={t.file.choose} accept=".csv,.tsv,.txt,text/csv,text/plain" onFiles={async ([file]) => file && (setDone(0), setText(decodeFile(await file.arrayBuffer())))} />
      </div>
      <p role="status">{copied && t.file.copied}</p>
      <div className={css.field}>
        <label htmlFor={id}>{t.file.paste}</label>
        <textarea id={id} rows={6} value={text} spellCheck={false} onChange={(e) => (setText(e.target.value), setDone(0))} />
      </div>
      {found?.missingAddress && (
        <p className={css.error} role="alert">
          {t.file.noAddress}
        </p>
      )}
      {found && !found.missingAddress && (
        <section className={css.found} aria-live="polite">
          <h2>{t.file.found(good.length)}</h2>
          {found.unknown.length > 0 && <p className="soft">{t.file.unknown(found.unknown.join(", "))}</p>}
          <ul className={css.lines}>
            {found.rows.map((r) => (
              <li key={r.line}>
                <span>
                  <strong>{String(r.facts.address ?? "–")}</strong> <span className="soft">{t.file.count(Object.keys(r.facts).length)}</span>
                  {twin(r.facts.address) && <span className={css.flag}> {t.file.replaces}</span>}
                </span>
                {r.problems.map((p) => (
                  <span key={p.column} className={css.error}>
                    {t.file.problem(p.column, p.value)}
                  </span>
                ))}
              </li>
            ))}
          </ul>
          {good.length > 0 && (
            <button type="button" className="action" disabled={busy} onClick={add}>
              {t.file.add(good.length)}
            </button>
          )}
        </section>
      )}
      {done > 0 && (
        <p role="status" className="lead">
          {t.file.done(done)}{" "}
          <a href={href("bostader")} className="quiet">
            {t.back}
          </a>
        </p>
      )}
    </>
  );
}
