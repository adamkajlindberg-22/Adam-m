import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Role } from "../src/index";
import { testDb } from "./setup";

let db: Awaited<ReturnType<typeof testDb>>;
const facts = (id: string, secret = "") => JSON.stringify({ id, slug: id.toLowerCase(), address: "Provgatan", secret });

beforeAll(async () => {
  db = await testDb();
  await db.own(`
    insert into portal.stores (source, synced_at) values ('maklarringen.se', now()), ('adam', now());
    insert into portal.listings (id, source, facts, first_seen, last_seen) values
      ('SOURCE1', 'maklarringen.se', '${facts("SOURCE1", "hemligt")}', now(), now()), ('ADAM1', 'adam', '${facts("ADAM1", "hemligt")}', now(), now());
    insert into portal.listing_overrides (listing_id, edit) values ('SOURCE1', '{"id":"SOURCE1","set":{"headline":"hemligt"}}');
    insert into portal.profile (edit) values ('{"set":{},"quotes":[{"text":"hemligt"}]}');
    insert into portal.media (id, owner, picture) values ('M1', 'source', '{}'), ('M2', 'adam', '{}');
    insert into portal.documents (id, file) values ('D1', '{"path":"hemligt"}');
    insert into portal.translations values ('hemligt', 'secret');
    insert into portal.sync_runs (source, started_by, status) values ('maklarringen.se', 'hand', 'ok'), ('maklarringen.se', 'hand', 'running');
    insert into portal.published (locale, portal) values ('sv', '{"homes":[]}');
  `);
});
afterAll(() => db.close());

/** The Studio is always someone. Here that is Adam. */
const run = (role: Role, text: string) => db.as(role, (q) => q(text), role === "portal_studio" ? "adam" : undefined);
const refused = (role: Role, text: string) => expect(run(role, text), `${role}: ${text}`).rejects.toThrow(/permission denied|row-level security/);
const touchesNothing = async (role: Role, text: string) => expect(await run(role, `${text} returning 1`), `${role}: ${text}`).toEqual([]);

const inner = ["stores", "listings", "listing_overrides", "profile", "media", "documents", "translations", "sync_runs", "audit_log", "guide", "knowledge_sources", "document_reads", "document_pages", "media_versions", "model_results", "films"];
/** Everything about people. `people.test.ts`, `mandates.test.ts` and `app.test.ts` try to get at every one of them from the wrong side. */
const PEOPLE_TABLES = ["applications", "attempts", "attendances", "challenges", "client_cards", "diaries", "document_access", "feedback", "invitations", "memberships", "messages", "observations", "passkeys", "person_files", "previews", "published_homes", "questions", "roles", "room_homes", "rooms", "second_factors", "seller_consents", "sessions", "settings", "users", "conversations", "conversation_turns", "saved_searches", "plans", "ai_usage", "picture_requests", "picture_answers", "intakes", "sale_steps", "sale_updates", "text_requests", "text_answers", "home_views", "homes", "home_events", "receipts", "home_reminders", "devices"];

describe("the database", () => {
  it("has row level security on every table, and none that this test has missed", async () => {
    const { rows } = await db.pg.query<{ relname: string; relrowsecurity: boolean }>("select relname, relrowsecurity from pg_class where relnamespace = 'portal'::regnamespace and relkind = 'r' order by 1");
    expect(rows.filter((r) => !r.relrowsecurity)).toEqual([]);
    expect(rows.map((r) => r.relname)).toEqual([...inner, ...PEOPLE_TABLES, "published"].sort());
  });

  it.each(inner)("lets no visitor read %s", (table) => refused("anon", `select * from portal.${table}`));
  it.each(["portal_importer", "anon"] as const)("lets %s reach nothing about people", async (role) => {
    for (const table of PEOPLE_TABLES.filter((t) => t !== "published_homes" && t !== "document_access")) await refused(role, `select * from portal.${table}`);
    await refused("anon", "select * from portal.published_homes");
  });
  it("gives the Studio's role nothing at all without a person", async () => {
    const alone = (text: string) => db.as("portal_studio", (q) => q(text));
    for (const table of ["listings", "listing_overrides", "profile", "audit_log", "users", "messages", "settings"]) expect(await alone(`select * from portal.${table}`), table).toEqual([]);
    expect(await alone("update portal.listing_overrides set edit = edit returning 1")).toEqual([]);
  });
  it("lets a visitor read the finished pages and change nothing", async () => {
    expect(await run("anon", "select locale from portal.published")).toEqual([{ locale: "sv" }]);
    await refused("anon", "update portal.published set portal = '{}'");
    await refused("anon", "insert into portal.published (locale, portal) values ('en', '{}')");
  });

  it("keeps the import out of Adam's layer, his profile, his own homes and his pictures", async () => {
    await refused("portal_importer", "update portal.listing_overrides set edit = '{\"id\":\"SOURCE1\"}'");
    await refused("portal_importer", "insert into portal.listing_overrides (listing_id, edit) values ('ADAM1', '{\"id\":\"ADAM1\"}')");
    await refused("portal_importer", "update portal.profile set edit = '{}'");
    await touchesNothing("portal_importer", "update portal.listings set facts = facts where id = 'ADAM1'");
    await refused("portal_importer", `insert into portal.listings (id, source, facts, first_seen, last_seen) values ('X', 'adam', '${facts("X")}', now(), now())`);
    await touchesNothing("portal_importer", "update portal.media set picture = '{}' where id = 'M2'");
    await refused("portal_importer", "update portal.listings set source = 'adam' where id = 'SOURCE1'");
  });
  it("keeps the Studio from changing what the source said and what the log says", async () => {
    await touchesNothing("portal_studio", "update portal.listings set facts = facts where id = 'SOURCE1'");
    await refused("portal_studio", `insert into portal.listings (id, source, facts, first_seen, last_seen) values ('X', 'maklarringen.se', '${facts("X")}', now(), now())`);
    await refused("portal_studio", "update portal.sync_runs set status = 'ok'");
    await refused("portal_studio", "update portal.documents set file = '{}'");
    await refused("portal_studio", "insert into portal.audit_log (by, action, \"table\", row_id) values ('x', 'x', 'x', 'x')");
  });
  it.each(["anon", "portal_importer", "portal_studio"] as const)("lets %s delete nothing at all", async (role) => {
    for (const table of [...inner, "published"]) await refused(role, `delete from portal.${table}`);
  });
  it("keeps a finished run as it was", () => touchesNothing("portal_importer", "update portal.sync_runs set status = 'failed' where status = 'ok'"));

  it("writes down who changed what, and lets nobody touch the log, not even the owner", async () => {
    await run("portal_studio", "update portal.listing_overrides set edit = '{\"id\":\"SOURCE1\",\"set\":{\"headline\":\"Ny\"}}'");
    await run("portal_importer", "update portal.listings set last_seen = now() where id = 'SOURCE1'");
    const log = await run("portal_studio", "select by, action, \"table\", row_id, before->'edit'->'set'->>'headline' as was, after->'edit'->'set'->>'headline' as now from portal.audit_log where action = 'update'");
    expect(log).toEqual([{ by: "portal_studio", action: "update", table: "listing_overrides", row_id: "SOURCE1", was: "hemligt", now: "Ny" }]);
    await expect(db.own("update portal.audit_log set by = 'someone'")).rejects.toThrow(/cannot be changed|not changed/);
    await expect(db.own("delete from portal.audit_log")).rejects.toThrow(/not changed/);
  });
});
