"use client";
import { records, type SyncRun } from "@ljuset/domain";
import { useStudio, useStudioWords } from "./context";
import css from "./Studio.module.css";

/** When the profile was read last, and a way to read it now. */
export function SourceLine() {
  const { library, fetchNow, busy } = useStudio();
  const { t, moment } = useStudioWords();
  const good = library.runs.find((r) => r.status === "ok");
  const last = library.runs.find((r) => r.status !== "running");
  return (
    <div className={css.source}>
      <p>
        {good ? t.source.read(moment(good.finishedAt!)) : t.source.never} {last?.status === "failed" && t.source.failed} {!fetchNow && t.source.noFetch}
      </p>
      {fetchNow && (
        <button type="button" className={css.second} disabled={busy} onClick={fetchNow}>
          {busy ? t.source.fetching : t.source.fetch}
        </button>
      )}
    </div>
  );
}

export function Log() {
  const { library } = useStudio();
  const { t, moment } = useStudioWords();
  const news = useNews();
  return (
    <>
      <h1 tabIndex={-1}>{t.log.title}</h1>
      <p className="lead">{t.log.text}</p>
      <SourceLine />
      {!library.runs.length && <p>{t.log.none}</p>}
      <ol className={css.log}>
        {library.runs.map((run) => (
          <li key={run.id} data-status={run.status}>
            <div>
              <time dateTime={run.startedAt}>{moment(run.startedAt)}</time>
              <span className="soft">{t.log.by[run.startedBy]}</span>
            </div>
            <ul>
              {news(run).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </>
  );
}

function useNews() {
  const { library } = useStudio();
  const { t } = useStudioWords();
  const names = new Map(records(library).map((r) => [r.stored.listing.id, r.stored.listing.address]));
  const name = (id: string) => names.get(id) ?? id;
  const words = (fields: string[]) => [...new Set(fields.map((f) => (t.facts[f] ?? t.log.other[f] ?? t.log.rest).toLowerCase()))].join(", ");
  return (run: SyncRun): string[] => {
    if (run.status === "running") return [t.log.running];
    if (run.status === "failed") return [t.log.failed[run.error?.code ?? "other"]];
    const r = run.report!;
    const lines = [
      ...r.added.map((id) => t.log.added(name(id))),
      ...r.changed.map((c) => t.log.changed(name(c.id), words(c.fields))),
      ...r.returned.map((id) => t.log.returned(name(id))),
      ...r.missing.map((id) => t.log.missing(name(id))),
      ...(r.unreadable ?? []).map((u) => t.log.unreadable(name(u.id))),
      ...(run.failedFiles?.length ? [t.log.files(run.failedFiles.length)] : []),
    ];
    return lines.length ? lines : [t.log.nothing];
  };
}
