import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashCode, newCode, type StaffCommand } from "@ljuset/domain";
import { backUp, backups, checkBackup, KEEP_DAYS, maklarringenSource, readPortal, restore, runStaff, syncOnce, useKey, type Files } from "../src/index";
import { TestAgency, testDb, testFiles } from "./setup";

type TestDb = Awaited<ReturnType<typeof testDb>>;
const KEY = "ett-prov-som-inte-hemligt-alls-2026";
const agency = new TestAgency();
let db: TestDb;
let files: Files;
const adam = (command: StaffCommand) => runStaff(db, "adam", command);

/** Every row there is, as text, so that nothing can differ unseen. */
async function everything(from: TestDb): Promise<Record<string, string[]>> {
  const { rows } = await from.pg.query<{ name: string }>("select tablename as name from pg_tables where schemaname = 'portal' order by 1");
  const all: Record<string, string[]> = {};
  for (const { name } of rows) all[name] = (await from.pg.query<{ row: string }>(`select to_jsonb(t)::text as row from portal."${name}" t order by 1`)).rows.map((r) => r.row);
  return all;
}

beforeAll(async () => {
  await agency.open();
  db = await testDb();
  files = await testFiles();
  agency.put("OBJ1");
  await syncOnce({ db, files, source: maklarringenSource("/profil", agency.origin), agentId: "HAN_TEST", startedBy: "hand" });
  const code = newCode();
  await adam({ do: "invite", id: "mia", role: "member", contact: { name: "Test mia", email: "mia@example.test", language: "sv" }, homes: ["OBJ1"], key: { id: "key-mia", hash: await hashCode(code) } });
  await adam({ do: "card", card: { id: "mia", note: "hemligt om mia" } });
  expect(await useKey(db, code, "test")).toMatchObject({ status: "open" });
  await files.write("private/mia.webp", Buffer.from("Mias egen bild"));
});
afterAll(async () => {
  await agency.close();
  await db.close();
});

describe("a copy of everything", () => {
  it("comes back whole in an empty portal, and everyone has to sign in again", async () => {
    const to = await testFiles();
    const made = await backUp({ db, files, to, key: KEY, now: new Date("2026-05-01T02:00:00Z") });
    expect(made).toMatchObject({ day: "2026-05-01", files: (await files.list()).length });

    const other = await testDb();
    const otherFiles = await testFiles();
    await restore({ db: other, files: otherFiles, from: to, key: KEY });
    const [was, is] = [await everything(db), await everything(other)];
    expect(was.sessions).toHaveLength(1);
    expect(is.sessions).toEqual([]);
    expect({ ...is, sessions: [], attempts: [] }).toEqual({ ...was, sessions: [], attempts: [] });
    expect(is.users!.length).toBeGreaterThan(1);
    expect((await otherFiles.list()).sort()).toEqual((await files.list()).sort());
    expect((await otherFiles.read("private/mia.webp"))?.toString()).toBe("Mias egen bild");
    expect((await other.as("anon", (q) => readPortal(q, "sv"))).homes).toHaveLength(1);

    // The rules are on again: the log cannot be changed, and it goes on where it was.
    await expect(other.pg.query("delete from portal.audit_log")).rejects.toThrow();
    await runStaff(other, "adam", { do: "card", card: { id: "mia", note: "ny" } });
    expect((await everything(other)).audit_log!.length).toBeGreaterThan(was.audit_log!.length);
    await other.close();
  });

  it("is of no use without the key, and says so when a file has been changed", async () => {
    const to = await testFiles();
    await backUp({ db, files, to, key: KEY });
    const kept = await to.list();
    for (const path of kept) expect((await to.read(path))!.toString("latin1")).not.toMatch(/mia|Testgatan/i);
    expect(await checkBackup({ from: to, key: KEY })).toMatchObject({ lost: [] });
    await expect(checkBackup({ from: to, key: `${KEY}x` })).rejects.toThrow();
    const broken = kept.find((p) => p.startsWith("files/"))!;
    const bytes = (await to.read(broken))!;
    bytes[bytes.length - 1]! ^= 1;
    await to.write(broken, bytes);
    expect((await checkBackup({ from: to, key: KEY })).lost).toHaveLength(1);
    const other = await testDb();
    await expect(restore({ db: other, files: await testFiles(), from: to, key: KEY })).rejects.toThrow(/broken|missing/);
    await other.close();
  });

  it("is never put on top of a portal in use", async () => {
    const to = await testFiles();
    await backUp({ db, files, to, key: KEY });
    await expect(restore({ db, files, from: to, key: KEY })).rejects.toThrow(/in use/);
  });

  it("is kept for a while, and what someone has taken away is then gone from the copies too", async () => {
    const to = await testFiles();
    const day = (n: number) => new Date(Date.UTC(2026, 5, n, 2));
    await files.write("private/brief.webp", Buffer.from("En bild som tas bort"));
    await backUp({ db, files, to, key: KEY, now: day(1) });
    const most = (await to.list()).length;
    await files.remove("private/brief.webp");
    for (let n = 2; n <= KEEP_DAYS + 1; n++) await backUp({ db, files, to, key: KEY, now: day(n) });
    const days = await backups(to);
    expect(days).toHaveLength(KEEP_DAYS);
    expect(days.at(-1)).toBe("2026-06-02");
    // One day's list went and one came for each night, and the picture went with the last list that had it.
    expect((await to.list()).length).toBe(most - 1 + KEEP_DAYS - 1);
  });
});
