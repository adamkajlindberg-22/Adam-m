import { applyCommand, type Library, type StudioCommand } from "@ljuset/domain";
import type { Db } from "./db";
import { loadLibrary, lock, publish, saveLibrary } from "./library";
import { announceMoves } from "./people";

/** Adam's own id. He is made by the database itself, and there is only one. */
export const ADAM_ID = "adam";

export const openLibrary = (db: Db, person = ADAM_ID): Promise<Library> => db.as("portal_studio", loadLibrary, person);

/** Carries out one thing Adam or his assistant does, and gives back the library as it is afterwards. */
export const runCommand = (db: Db, command: StudioCommand, person = ADAM_ID): Promise<Library> =>
  db.as(
    "portal_studio",
    async (q) => {
      await lock(q);
      const before = await loadLibrary(q);
      const after = applyCommand(before, command, new Date().toISOString());
      await saveLibrary(q, before, after, "adam");
      if (command.do !== "picture" && command.do !== "document") {
        await publish(q, after);
        await announceMoves(q, before, after);
      }
      return loadLibrary(q);
    },
    person,
  );
