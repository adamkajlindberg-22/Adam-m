import { applyCommand, type Library, type StudioCommand } from "@ljuset/domain";
import type { Db } from "./db";
import { loadLibrary, lock, saveLibrary } from "./library";
import { publish } from "./publish";
import { announce } from "./people";

/** Adam's own id. He is made by the database itself, and there is only one. */
export const ADAM_ID = "adam";

export const openLibrary = (db: Db, person = ADAM_ID): Promise<Library> => db.as("portal_studio", (q) => loadLibrary(q, "adam"), person);

/** What a visitor can notice. A new picture, version or film is not seen until it is put to use. */
const SEEN = new Set<StudioCommand["do"]>(["edit", "own", "profile", "guide"]);

/** Carries out one thing Adam or his assistant does, and gives back the library as it is afterwards. */
export const runCommand = (db: Db, command: StudioCommand, person = ADAM_ID): Promise<Library> =>
  db.as(
    "portal_studio",
    async (q) => {
      await lock(q);
      const before = await loadLibrary(q, "adam");
      const after = applyCommand(before, command, new Date().toISOString());
      await saveLibrary(q, before, after, "adam");
      if (SEEN.has(command.do)) {
        await publish(q, after);
        await announce(q, before, after);
      }
      return loadLibrary(q, "adam");
    },
    person,
  );
