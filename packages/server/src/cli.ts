/**
 * The portal from the command line:
 *   migrate            builds the database, or brings it up to date
 *   seed [folder]      puts in Adam's layer from the repository, and translations and questions from a private folder
 *   sync               reads Adam's profile now
 *   read               reads the text of documents that are new or changed
 *   check              asks the sources whether they still say what our answers build on
 *   dump <file>        writes the whole library to a file, and the documents' words to pages.json beside it, for the private test link
 *   reset [e-mail]     takes away the passkeys, codes and sessions of Adam or an assistant who has lost their phone
 *   backup [check]     makes today's copy of the database and the files, or opens the newest one and tries every file in it
 *   restore [day]      puts a copy back in an empty database, and builds the database first
 *   reviewer [off]     makes the key that Apple and Google try the app with, or takes the account away again
 */
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { buildPortal, englishOf, tasksOf, untranslated, type DocumentPage, type ListingOverride } from "@ljuset/domain";
import { ENTRANCE, LISTING_OVERRIDES, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import { ADAM, ADAM_ID, backupFiles, backUp, checkBackup, checkSources, closeReviewer, connect, DATA_DIR, diskFiles, maklarringenSource, openLibrary, openReviewer, readDocuments, restore, syncOnce, type Query } from "./index";
import { loadLibrary, lock } from "./library";
import { publish } from "./publish";
import { resetFactors } from "./door";
import { migrate } from "./migrate";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const [command, argument] = process.argv.slice(2);
const db = connect(url);

const readJson = async <T>(file: string): Promise<T | undefined> => (existsSync(file) ? (JSON.parse(await readFile(file, "utf8")) as T) : undefined);

function copies() {
  const to = backupFiles();
  const key = process.env.BACKUP_KEY;
  if (!to || !key) throw new Error("Set BACKUP_DIR and BACKUP_KEY");
  return { to, key };
}

/** Only fills what is empty. What Adam has written since is his. */
async function seed(q: Query, folder: string) {
  const english = (await readJson<Record<string, string>>(join(folder, "en.json"))) ?? {};
  const questions = (await readJson<Record<string, ListingOverride["questions"]>>(join(folder, "questions.json"))) ?? {};
  await lock(q);
  for (const [sv, en] of Object.entries(english)) await q("insert into portal.translations (swedish, english) values ($1, $2) on conflict (swedish) do update set english = excluded.english", [sv, en]);
  const { stores, edits } = await loadLibrary(q);
  const homes = new Set(stores.flatMap((s) => s.listings.map((l) => l.listing.id)));
  const written = new Set(edits.map((e) => e.id));
  const fresh = LISTING_OVERRIDES.filter((o) => homes.has(o.id) && !written.has(o.id)).map((o) => ({ ...o, ...(questions[o.id] ? { questions: questions[o.id] } : {}) }));
  for (const edit of fresh) await q("insert into portal.listing_overrides (listing_id, edit) values ($1, $2::text::jsonb)", [edit.id, JSON.stringify(edit)]);
  await publish(q, await loadLibrary(q));
  return `${fresh.length} layers and ${Object.keys(english).length} translations`;
}

try {
  switch (command) {
    case "migrate":
      console.log((await migrate(url)).join("\n") || "nothing new");
      break;
    case "seed":
      console.log(await db.as("portal_studio", (q) => seed(q, resolve(process.env.INIT_CWD ?? ".", argument ?? "packages/domain/src/fixtures/private")), ADAM_ID));
      break;
    case "sync": {
      const result = await syncOnce({ db, files: diskFiles(DATA_DIR), source: maklarringenSource(), agentId: ADAM.id, startedBy: "hand" });
      const library = await openLibrary(db);
      console.log(JSON.stringify(result, null, 1));
      for (const task of tasksOf(library)) console.log("for Adam:", JSON.stringify(task));
      for (const text of untranslated(buildPortal(library, ENTRANCE), englishOf(library, OVERRIDES_IN_ENGLISH))) console.log("no English yet:", text.slice(0, 90));
      if (result.status === "failed") process.exitCode = 1;
      break;
    }
    case "read":
      for (let left = 1; left > 0; ) {
        const result = await readDocuments({ db, files: diskFiles(DATA_DIR) });
        for (const d of result.read) console.log(`${d.pages} pages`, d.name, d.error ?? "");
        left = result.read.length ? result.left : 0;
      }
      break;
    case "check":
      for (const s of await checkSources({ db, today: new Date().toISOString().slice(0, 10), most: 200 })) console.log(s.ok ? "same" : "changed", s.url, ...s.lost.map((x) => `\n  gone: ${x}`));
      break;
    case "dump": {
      const file = resolve(process.env.INIT_CWD ?? ".", argument!);
      await writeFile(file, JSON.stringify(await openLibrary(db)));
      const pages = await db.as("portal_studio", (q) => q<{ id: string; pages: DocumentPage[] }>("select document_id as id, jsonb_agg(jsonb_build_object('page', page, 'text', text, 'scanned', scanned) order by page) as pages from portal.document_pages where text <> '' group by 1 order by 1"), ADAM_ID);
      await writeFile(join(dirname(file), "pages.json"), JSON.stringify(Object.fromEntries(pages.map((p) => [p.id, p.pages]))));
      break;
    }
    case "reset": {
      const [person] = argument
        ? await db.as("portal_studio", (q) => q<{ id: string }>("select u.id from portal.users u join portal.roles r on r.user_id = u.id where u.email = $1 and r.role in ('owner', 'assistant')", [argument.toLowerCase()]), ADAM_ID)
        : [{ id: ADAM_ID }];
      if (!person) throw new Error("No one who works here has that address");
      await resetFactors(db, person.id);
      console.log("Signed out everywhere. The next sign-in asks for a new second factor.");
      break;
    }
    case "backup": {
      const { to, key } = copies();
      if (argument === "check") {
        const found = await checkBackup({ from: to, key });
        console.log(`${found.day}: ${found.rows} rows and ${found.files} files, ${found.lost.length ? `of which these cannot be opened:\n${found.lost.join("\n")}` : "all of them whole"}`);
        if (found.lost.length) process.exitCode = 1;
        break;
      }
      const made = await backUp({ db, files: diskFiles(DATA_DIR), to, key });
      console.log(`${made.day}: ${made.rows} rows and ${made.files} files, ${made.added} of them new`);
      break;
    }
    case "restore": {
      const { to: from, key } = copies();
      const found = await checkBackup({ from, key, day: argument });
      if (found.lost.length) throw new Error(`Nothing was put back, since these files cannot be opened:\n${found.lost.join("\n")}`);
      // The database is built as it was that day, filled, and then brought up to date.
      await migrate(url, found.migrations);
      const back = await restore({ db, files: diskFiles(DATA_DIR), from, key, day: found.day });
      await migrate(url);
      console.log(`The portal is as it was ${back.at}: ${back.rows} rows and ${back.files} files. Everyone has to sign in again.`);
      break;
    }
    case "reviewer": {
      if (argument === "off") {
        await closeReviewer(db, ADAM_ID, diskFiles(DATA_DIR));
        console.log("The account is gone, and its key opens nothing.");
        break;
      }
      const { code, until } = await openReviewer(db, ADAM_ID);
      console.log(`${process.env.SITE_URL ?? ""}/en/nyckel/${code}\nopens until ${until.slice(0, 10)}. Write it in the notes to the reviewer and nowhere else.`);
      break;
    }
    default:
      throw new Error("Say migrate, seed, sync, read, check, dump, reset, backup, restore or reviewer");
  }
} finally {
  await db.close();
}
