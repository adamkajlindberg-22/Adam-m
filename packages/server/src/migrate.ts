import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";

const MIGRATIONS = join(import.meta.dirname, "../migrations");

export async function migrations(): Promise<{ name: string; text: string }[]> {
  const names = (await readdir(MIGRATIONS)).filter((n) => n.endsWith(".sql")).sort();
  return Promise.all(names.map(async (name) => ({ name, text: await readFile(join(MIGRATIONS, name), "utf8") })));
}

/** Runs what has not been run before, each file whole or not at all. With `only` it stops where a copy of the database was made. */
export async function migrate(url: string, only?: string[]): Promise<string[]> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql`create table if not exists public.portal_migrations (name text primary key, run_at timestamptz not null default now())`;
    await sql`alter table public.portal_migrations enable row level security`;
    const done = new Set((await sql<{ name: string }[]>`select name from public.portal_migrations`).map((r) => r.name));
    const next = (await migrations()).filter((m) => !done.has(m.name) && (!only || only.includes(m.name)));
    for (const { name, text } of next) {
      await sql.begin(async (tx) => {
        await tx.unsafe(text).simple();
        await tx`insert into public.portal_migrations (name) values (${name})`;
      });
    }
    return next.map((m) => m.name);
  } finally {
    await sql.end({ timeout: 5 });
  }
}
