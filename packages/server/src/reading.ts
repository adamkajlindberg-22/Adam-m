import { readReport, type DocumentPage } from "@ljuset/domain";
import { ENTRIES } from "@ljuset/domain/knowledge";
import type { Db, Query } from "./db";
import type { Files } from "./files";
import { loadLibrary, lock } from "./library";
import { publish } from "./publish";
import quotes from "../knowledge/quotes.json" with { type: "json" };

export interface Read {
  id: string;
  name: string;
  pages: number;
  error?: string;
}

/**
 * Reads the text of the documents that have come or changed since last time, a few at a time, since a scanned one takes a while. After `seconds` no new one is begun.
 * What is found goes in together with the version it was read from, so an answer never quotes a page that has been replaced.
 */
export async function readDocuments(o: { db: Db; files: Files; most?: number; seconds?: number; read?: (bytes: Uint8Array) => Promise<DocumentPage[]> }): Promise<{ read: Read[]; left: number }> {
  const { db, files, most = 3 } = o;
  const read = o.read ?? (await import("./pages")).readPages;
  const library = await db.as("portal_importer", loadLibrary);
  const named = new Map(
    [...library.stores.flatMap((s) => s.listings.flatMap((l) => l.listing.documents)), ...library.edits.flatMap((e) => e.documents ?? [])].map((d) => [d.id, d]),
  );
  const due = Object.entries(library.documents).filter(([id, d]) => named.has(id) && d.read !== d.hash);
  const done: Read[] = [];
  const stop = Date.now() + (o.seconds ?? Infinity) * 1000;
  for (const [id, { path, hash }] of due.slice(0, most)) {
    if (done.length && Date.now() > stop) break;
    const { name, kind } = named.get(id)!;
    let pages: DocumentPage[] = [];
    let error: string | undefined;
    try {
      const bytes = await files.read(`documents/${path}`);
      if (!bytes) throw new Error("the file is gone");
      pages = await read(bytes);
    } catch (e) {
      // Written down as read without pages, so that one broken file does not stand in the way of the rest every time.
      error = (e as Error).message;
    }
    const report = kind === "annual-report" ? readReport(id, pages) : undefined;
    await db.as("portal_importer", async (q) => {
      // No role may delete anything in the library. A page that the new version does not have is left empty.
      await q("update portal.document_pages set text = '' where document_id = $1", [id]);
      const text = pages.filter((p) => p.text.trim()).map(({ page, text: words, scanned }) => ({ page, text: words.replaceAll("\0", ""), scanned: !!scanned }));
      await q("insert into portal.document_pages (document_id, page, text, scanned) select $1, page, text, scanned from jsonb_to_recordset($2::text::jsonb) as p(page int, text text, scanned boolean) on conflict (document_id, page) do update set text = excluded.text, scanned = excluded.scanned", [id, JSON.stringify(text)]);
      await q(
        `insert into portal.document_reads (document_id, hash, report) values ($1, $2, $3::text::jsonb)
         on conflict (document_id) do update set hash = excluded.hash, report = excluded.report, read_at = now()`,
        [id, hash, report ? JSON.stringify(report) : null],
      );
    });
    done.push({ id, name, pages: pages.length, ...(error ? { error } : {}) });
  }
  if (done.length)
    await db.as("portal_importer", async (q) => {
      await lock(q);
      await publish(q, await loadLibrary(q));
    });
  return { read: done, left: Math.max(0, due.length - done.length) };
}

/** The text of one document, for whoever is asking. The database gives nothing to someone who may not open it. */
export const pagesOf = (q: Query, id: string) =>
  q<DocumentPage>("select page, text, scanned from portal.document_pages where document_id = $1 and text <> '' order by page", [id]);

/* ---- Are the sources still saying what we say they say? ---- */

export interface SourceCheck {
  url: string;
  checkedAt: string;
  ok: boolean;
  /** Sentences that our answers rest on and that no longer stand there. */
  lost: string[];
}
const bare = (html: string) =>
  html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(nbsp|#160|#xa0);/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&(?:shy|#173|#xad);|\u00ad/gi, "")
    .replace(/&([aouAOU])(uml|ring);/g, (_, l: string, m: string) => ({ auml: "ä", ouml: "ö", aring: "å", Auml: "Ä", Ouml: "Ö", Aring: "Å", uuml: "ü", Uuml: "Ü" })[l + m] ?? l)
    .replace(/&(?:ndash|mdash|#8211|#8212);/g, "-");
/** Letters and digits only, so that a new line break or a link in the middle of a sentence is no change. */
const letters = (s: string) => s.toLocaleLowerCase("sv").replace(/[^\p{L}\d]+/gu, "");

/** Reads the sources that are due and notes which sentences are gone. A page that does not answer is not counted as changed. */
export async function checkSources(o: { db: Db; today: string; most?: number; open?: (url: string) => Promise<string> }): Promise<SourceCheck[]> {
  const open = o.open ?? (async (url: string) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "LjusetHemma/1.0" } });
    if (!res.ok) throw new Error(String(res.status));
    return res.text();
  });
  const known = new Map((await o.db.as("portal_importer", readSourceChecks)).map((c) => [c.url, c]));
  const every = new Map<string, number>();
  for (const e of ENTRIES) for (const s of [e.source, ...(e.more ?? [])]) if (s) every.set(s.url, Math.min(every.get(s.url) ?? 3650, e.checkEveryDays));
  const age = (url: string) => (known.has(url) ? (Date.parse(o.today) - Date.parse(known.get(url)!.checkedAt)) / 86_400_000 : Infinity);
  // Read more often than the answers grow old, so that Adam has time to look before they do.
  const due = Object.entries(quotes as Record<string, { quotes: string[] }>).filter(([url]) => age(url) >= (every.get(url) ?? 30) / 3).slice(0, o.most ?? 5);
  const done: SourceCheck[] = [];
  for (const [url, { quotes: sentences }] of due) {
    let page: string;
    try {
      page = letters(bare(await open(url)));
    } catch {
      continue;
    }
    const lost = sentences.filter((s) => !page.includes(letters(s)));
    done.push({ url, checkedAt: new Date().toISOString(), ok: !lost.length, lost });
  }
  await o.db.as("portal_importer", async (q) => {
    for (const c of done)
      await q("insert into portal.knowledge_sources (url, checked_at, ok, lost) values ($1, $2::timestamptz, $3::boolean, $4::text::jsonb) on conflict (url) do update set checked_at = excluded.checked_at, ok = excluded.ok, lost = excluded.lost", [c.url, c.checkedAt, c.ok, JSON.stringify(c.lost)]);
  });
  return done;
}
export const readSourceChecks = (q: Query) => q<SourceCheck>("select url, portal.iso(checked_at) as \"checkedAt\", ok, lost from portal.knowledge_sources order by url");
