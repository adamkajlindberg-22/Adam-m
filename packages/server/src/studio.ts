import { applyCommand, type Library, type StoredPicture, type StudioCommand } from "@ljuset/domain";
import type { Db } from "./db";
import { loadLibrary, lock, publish, saveLibrary } from "./library";

export const openLibrary = (db: Db): Promise<Library> => db.as("portal_studio", loadLibrary);

/** Carries out one thing Adam does and gives back the library as it is afterwards. */
export const runCommand = (db: Db, command: StudioCommand): Promise<Library> =>
  db.as("portal_studio", async (q) => {
    await lock(q);
    const before = await loadLibrary(q);
    const after = applyCommand(before, command, new Date().toISOString());
    await saveLibrary(q, before, after, "adam");
    if (command.do !== "picture") await publish(q, after);
    return loadLibrary(q);
  });

export const storePicture = (db: Db, id: string, picture: StoredPicture) => runCommand(db, { do: "picture", id, picture });
