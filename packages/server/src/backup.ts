import { gunzipSync, gzipSync } from "node:zlib";
import type { Db, Query } from "./db";
import type { Files } from "./files";
import { decryptBytes, encryptBytes, markOf } from "./secrets";

/**
 * A copy of the whole portal, once a day: every row in the database and every file, locked with a key of its own.
 * It is written with nothing but this code, so that it can be put back on any Postgres, at any host.
 *
 *   days/2026-05-01.bin   the rows of that day, and which files there were
 *   files/<mark>.bin      each file once, however many days have it
 */

/** How many days are kept. What a client has had removed is gone from the copies when the last of them is. */
export const KEEP_DAYS = 14;
/** Good for a moment only. Without them everyone signs in again, which is right after something has gone wrong. */
const LEFT_OUT = ["sessions", "devices", "challenges", "attempts"];

interface Copy {
  at: string;
  migrations: string[];
  tables: { name: string; rows: string[] }[];
  /** The mark of what is in each file. */
  files: Record<string, string>;
}

const dayPath = (day: string) => `days/${day}.bin`;
const filePath = (mark: string) => `files/${mark}.bin`;
const lock = (key: string, bytes: Uint8Array) => encryptBytes(key, "backup", bytes);
const unlock = (key: string, bytes: Uint8Array) => decryptBytes(key, "backup", bytes);
const mark = (key: string, bytes: Uint8Array) => markOf(key, "backup-files", bytes);

/** The tables, each one after those it points at. */
async function tablesOf(q: Query): Promise<string[]> {
  const names = (await q<{ name: string }>("select tablename::text as name from pg_tables where schemaname = 'portal' order by 1")).map((r) => r.name).filter((n) => !LEFT_OUT.includes(n));
  const points = await q<{ from: string; to: string }>(
    `select f.relname::text as "from", t.relname::text as "to" from pg_constraint c join pg_class f on f.oid = c.conrelid join pg_class t on t.oid = c.confrelid
     where c.contype = 'f' and c.connamespace = 'portal'::regnamespace and c.conrelid <> c.confrelid`,
  );
  const done: string[] = [];
  while (done.length < names.length) {
    const next = names.filter((n) => !done.includes(n) && points.every((p) => p.from !== n || done.includes(p.to)));
    if (!next.length) throw new Error(`These tables cannot be put in order: ${names.filter((n) => !done.includes(n)).join(", ")}`);
    done.push(...next);
  }
  return done;
}
/** As text all the way, since a number or a time could lose something on its way through JavaScript. */
const rowsOf = async (q: Query, table: string) => (await q<{ row: string }>(`select to_jsonb(t)::text as row from portal."${table}" t order by 1`)).map((r) => r.row);

/** The days there are copies of, the newest first. */
export const backups = async (from: Files) => (await from.list()).flatMap((p) => /^days\/(\d{4}-\d\d-\d\d)\.bin$/.exec(p)?.[1] ?? []).sort().reverse();

async function open(from: Files, key: string, day?: string): Promise<{ day: string; copy: Copy }> {
  const which = day ?? (await backups(from))[0];
  const bytes = which && (await from.read(dayPath(which)));
  if (!bytes) throw new Error(which ? `There is no copy of ${which}` : "There are no copies");
  return { day: which, copy: JSON.parse(gunzipSync(unlock(key, bytes)).toString("utf8")) as Copy };
}

export async function backUp(o: { db: Db; files: Files; to: Files; key: string; now?: Date }) {
  const { db, files, to, key, now = new Date() } = o;
  if (key.length < 24) throw new Error("The key for the copies has to be at least 24 characters");
  const copy = await db.owner(async (q): Promise<Copy> => {
    // Whoever is not the owner would get the rows they may see, and nobody would notice that the rest is missing. This makes it an error.
    await q("set local row_security = off");
    const tables = [];
    for (const name of await tablesOf(q)) tables.push({ name, rows: await rowsOf(q, name) });
    const [log] = await q<{ there: boolean }>("select to_regclass('public.portal_migrations') is not null as there");
    const migrations = log?.there ? (await q<{ name: string }>("select name from public.portal_migrations order by 1")).map((r) => r.name) : [];
    return { at: now.toISOString(), migrations, tables, files: {} };
  });
  let added = 0;
  for (const path of await files.list()) {
    const bytes = await files.read(path);
    // Someone may have taken it away since the list was made.
    if (!bytes) continue;
    const name = mark(key, bytes);
    copy.files[path] = name;
    if (await to.has(filePath(name))) continue;
    await to.write(filePath(name), lock(key, bytes));
    added++;
  }
  const day = copy.at.slice(0, 10);
  const whole = JSON.stringify(copy);
  await to.write(dayPath(day), lock(key, gzipSync(whole)));
  // A copy that cannot be opened is no copy, so it is opened at once.
  if (JSON.stringify((await open(to, key, day)).copy) !== whole) throw new Error("The copy could not be read back");
  await prune(to, key);
  return { day, rows: copy.tables.reduce((n, t) => n + t.rows.length, 0), files: Object.keys(copy.files).length, added };
}

/** Counted in copies and not in days, so that a schedule that has stopped never takes away the last ones. */
async function prune(to: Files, key: string) {
  const days = await backups(to);
  for (const day of days.slice(KEEP_DAYS)) await to.remove(dayPath(day));
  const needed = new Set<string>();
  for (const day of days.slice(0, KEEP_DAYS)) for (const name of Object.values((await open(to, key, day)).copy.files)) needed.add(filePath(name));
  for (const path of await to.list()) if (path.startsWith("files/") && !needed.has(path)) await to.remove(path);
}

async function fileIn(from: Files, key: string, name: string): Promise<Buffer | undefined> {
  const bytes = await from.read(filePath(name));
  if (!bytes) return undefined;
  try {
    const plain = unlock(key, bytes);
    return mark(key, plain) === name ? plain : undefined;
  } catch {
    return undefined;
  }
}

/** Opens a copy and every file in it, and says which are missing or broken. */
export async function checkBackup({ from, key, day }: { from: Files; key: string; day?: string }) {
  const found = await open(from, key, day);
  const lost: string[] = [];
  for (const [path, name] of Object.entries(found.copy.files)) if (!(await fileIn(from, key, name))) lost.push(path);
  return { day: found.day, at: found.copy.at, migrations: found.copy.migrations, rows: found.copy.tables.reduce((n, t) => n + t.rows.length, 0), files: Object.keys(found.copy.files).length, lost };
}

/** Puts a copy back, all of it or nothing, in a database that has been built but not used. */
export async function restore(o: { db: Db; files: Files; from: Files; key: string; day?: string }) {
  const { db, files, from, key } = o;
  const [used] = await db.owner((q) => q<{ used: boolean }>("select exists (select from portal.stores) or (select count(*) from portal.users) > 1 as used"));
  if (used?.used) throw new Error("This portal is in use. A copy is only put back in an empty one");
  const { day, copy } = await open(from, key, o.day);
  for (const [path, name] of Object.entries(copy.files)) {
    const bytes = await fileIn(from, key, name);
    if (!bytes) throw new Error(`A file in the copy is missing or broken: ${path}`);
    if (!(await files.read(path))?.equals(bytes)) await files.write(path, bytes);
  }
  await db.owner(async (q) => {
    const known = await tablesOf(q);
    const strange = copy.tables.filter((t) => !known.includes(t.name)).map((t) => t.name);
    if (strange.length) throw new Error(`The database lacks the tables ${strange.join(", ")}`);
    // The triggers write in the log, look at who is asking and stop deletions. Here the rows come back as they were.
    for (const name of known) await q(`alter table portal."${name}" disable trigger user`);
    for (const name of known.toReversed()) await q(`delete from portal."${name}"`);
    for (const name of known) {
      const rows = copy.tables.find((t) => t.name === name)?.rows ?? [];
      const columns = await q<{ name: string; identity: boolean }>(
        "select attname::text as name, attidentity <> '' as identity from pg_attribute where attrelid = $1::text::regclass and attnum > 0 and not attisdropped and attgenerated = '' order by attnum",
        [`portal."${name}"`],
      );
      const list = columns.map((c) => `"${c.name}"`).join(", ");
      for (let i = 0; i < rows.length; i += 2000)
        await q(`insert into portal."${name}" (${list}) overriding system value select ${list} from jsonb_populate_recordset(null::portal."${name}", $1::text::jsonb)`, [`[${rows.slice(i, i + 2000).join(",")}]`]);
      for (const c of columns.filter((x) => x.identity)) await q(`select setval(pg_get_serial_sequence($1, $2), coalesce((select max("${c.name}") from portal."${name}"), 0) + 1, false)`, [`portal."${name}"`, c.name]);
      const now = await rowsOf(q, name);
      if (now.length !== rows.length || now.some((r, n) => r !== rows[n])) throw new Error(`The table ${name} did not come back as it was`);
    }
    for (const name of known) await q(`alter table portal."${name}" enable trigger user`);
  });
  return { day, at: copy.at, rows: copy.tables.reduce((n, t) => n + t.rows.length, 0), files: Object.keys(copy.files).length };
}
