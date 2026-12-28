import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { diskFiles, type Db } from "../src/index";
import { migrations } from "../src/migrate";

/** The real migrations in a database that lives and dies with the test file. `reset` gives an empty one again. */
export async function testDb(): Promise<Db & { pg: PGlite; reset(): Promise<void> }> {
  const pg = await PGlite.create();
  const build = async () => {
    for (const { text } of await migrations()) await pg.exec(text);
  };
  await build();
  return {
    pg,
    reset: async () => {
      await pg.exec("drop schema portal cascade");
      await build();
    },
    as: (role, work, person) =>
      pg.transaction(async (tx) => {
        await tx.query("select set_config('portal.person_id', $1, true)", [person ?? ""]);
        await tx.exec(`set local role ${role}`);
        return work(async (text, values) => (await tx.query(text, values)).rows as never);
      }) as never,
    owner: (work) => pg.transaction((tx) => work(async (text, values) => (await tx.query(text, values)).rows as never)) as never,
    own: async (text) => void (await pg.exec(text)),
    close: () => pg.close(),
  };
}

export const testFiles = async () => diskFiles(await mkdtemp(join(tmpdir(), "ljuset-")));

export { TestAgency } from "./agency";
