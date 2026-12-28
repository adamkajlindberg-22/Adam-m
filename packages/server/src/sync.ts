import { foldSnapshot, OWN, records, type Library, type ListingSource, type SourceSnapshot, type StoredDocument, type SyncRun } from "@ljuset/domain";
import { SourceFormatError } from "@ljuset/domain/maklarringen";
import { ENTRANCE } from "@ljuset/domain/overrides";
import type { Db } from "./db";
import type { Files } from "./files";
import { loadLibrary, lock, saveLibrary } from "./library";
import { publish } from "./publish";
import { keepDocument, keepPicture, type KeptPicture, type MediaJob } from "./media";

/** A run that has not ended by then was cut off, and no longer keeps others out. */
const LONGEST = "15 minutes";

export type SyncResult = { status: "ok" | "failed"; run: SyncRun } | { status: "busy" };

/**
 * Reads the source and takes in what is new. Whatever goes wrong on the way, the portal keeps showing what it had:
 * nothing is written until the whole profile has been read, and then everything is written at once.
 */
export async function syncOnce(o: { db: Db; files: Files; source: ListingSource; agentId: string; startedBy: SyncRun["startedBy"] }): Promise<SyncResult> {
  const { db, source } = o;
  const id = await db.as("portal_importer", async (q) => {
    await q(
      `update portal.sync_runs set status = 'failed', finished_at = now(), error = '{"code":"stopped","message":"The run was cut off"}'
       where source = $1 and status = 'running' and started_at < now() - interval '${LONGEST}'`,
      [source.name],
    );
    const rows = await q<{ id: string }>("insert into portal.sync_runs (source, started_by) values ($1, $2) on conflict (source) where status = 'running' do nothing returning id", [source.name, o.startedBy]);
    return rows[0]?.id;
  });
  if (!id) return { status: "busy" };

  const finish = async (status: "ok" | "failed", run: Pick<SyncRun, "report" | "failedFiles" | "error">, write?: Parameters<Db["as"]>[1]) => {
    const done = await db.as("portal_importer", async (q) => {
      await write?.(q);
      await q("update portal.sync_runs set status = $2, finished_at = now(), report = $3::text::jsonb, failed_files = $4::text::jsonb, error = $5::text::jsonb where id = $1", [
        id,
        status,
        run.report ? JSON.stringify(run.report) : null,
        run.failedFiles?.length ? JSON.stringify(run.failedFiles) : null,
        run.error ? JSON.stringify(run.error) : null,
      ]);
      return (await loadLibrary(q)).runs.find((r) => r.id === id)!;
    });
    return { status, run: done };
  };

  try {
    const snapshot = await source.snapshot(o.agentId);
    const known = await db.as("portal_importer", loadLibrary);
    if (!snapshot.listings.length && suspicious(known, source.name)) {
      return await finish("failed", { error: { code: "empty", message: "The profile lists no homes" } });
    }
    const { media, documents, failed } = await keepFiles(snapshot, known, o.files);
    const run: Pick<SyncRun, "report" | "failedFiles"> = { failedFiles: failed };
    return await finish("ok", run, async (q) => {
      await lock(q);
      // Read again under the lock: Adam may have written something while the pictures were fetched.
      const before = await loadLibrary(q);
      const { library, report } = foldSnapshot(before, snapshot);
      const after: Library = { ...library, media: { ...before.media, ...media }, documents: { ...before.documents, ...documents } };
      run.report = report;
      await saveLibrary(q, before, after, "source");
      await publish(q, after);
    });
  } catch (error) {
    const message = (error as Error).message ?? String(error);
    const code = error instanceof SourceFormatError || error instanceof SyntaxError ? "format" : /fetch failed|timeout|aborted|^\d{3} for/i.test(message) ? "unreachable" : "other";
    return finish("failed", { error: { code, message: message.slice(0, 500) } });
  }
}

/** All homes gone at once is more often a fault at the source than the truth, so it takes two readings in a row. */
function suspicious(library: Library, source: string) {
  const had = library.stores.some((s) => s.source === source && s.listings.some((l) => !l.missingSince));
  const last = library.runs.find((r) => r.source === source && r.status !== "running");
  return had && last?.error?.code !== "empty";
}

async function keepFiles(snapshot: SourceSnapshot, known: Library, files: Files) {
  const jobs: MediaJob[] = snapshot.listings.flatMap((l) => {
    const slug = known.stores.flatMap((s) => s.listings).find((s) => s.listing.id === l.id)?.listing.slug ?? l.slug;
    const wide = fullScreen(known, l.id);
    return l.media.map((m, i) => ({ id: m.id, url: m.sourceUrl, path: `${slug}/${m.id.toLowerCase()}`, wide: wide.has(m.id) || i === 0, lossless: m.kind === "floorplan" }));
  });
  if (snapshot.agent.portraitUrl) jobs.push({ id: "agent", url: snapshot.agent.portraitUrl, path: "agent/portrait", wide: false, lossless: false });

  const media: Record<string, KeptPicture> = {};
  const documents: Record<string, StoredDocument> = {};
  const failed: string[] = [];
  const queue = [
    ...jobs.map((job) => async () => void (media[job.id] = await keepPicture(job, files, known.media[job.id]))),
    ...snapshot.listings.flatMap((l) => l.documents.map((d) => async () => void (documents[d.id] = await keepDocument(d, files, known.documents[d.id])))),
  ];
  const names = [...jobs.map((j) => j.path), ...snapshot.listings.flatMap((l) => l.documents.map((d) => `${l.slug}: ${d.name}`))];
  let next = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let i = next++; i < queue.length; i = next++) {
        try {
          await queue[i]!();
        } catch (error) {
          failed.push(`${names[i]}: ${(error as Error).message}`);
        }
      }
    }),
  );
  return { media, documents, failed };
}

/** Pictures that fill a screen somewhere: the entrance, the opening of a home and of each room. */
function fullScreen(library: Library, id: string): Set<string> {
  const edit = records(library).find((r) => r.source !== OWN && r.stored.listing.id === id)?.edit;
  return new Set([
    ...Object.values(ENTRANCE.lights).map((s) => s.media),
    ENTRANCE.threshold.from,
    ENTRANCE.threshold.to,
    ...ENTRANCE.rooms.map((r) => r.back),
    ...(edit?.hero ? [edit.hero] : []),
    ...(edit?.rooms ?? []).flatMap((r) => r.media.slice(0, 1)),
    ...(edit?.surroundings ?? []).slice(0, 2),
  ]);
}
