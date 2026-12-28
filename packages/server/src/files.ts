import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { randomUUID } from "node:crypto";

/** Where pictures and documents are kept. The disk now; a storage service in the EU behind the same calls later. */
export interface Files {
  /** Every file there is, in no certain order. */
  list(): Promise<string[]>;
  has(path: string): Promise<boolean>;
  read(path: string): Promise<Buffer | undefined>;
  /** A large file a piece at a time, as a player asks for it. `to` is the last byte of the piece. */
  open(path: string): Promise<{ size: number; part(from: number, to: number): ReadableStream<Uint8Array> } | undefined>;
  write(path: string, bytes: Uint8Array): Promise<void>;
  /** Only for what belongs to a person who is to be forgotten. */
  remove(path: string): Promise<void>;
}

/** The folder with our own copies. Outside the pages' folder, because pictures arrive while the site is running. */
export const DATA_DIR = resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || "../../.data/files");

/** Where the copies go. Another place than the files themselves, or both are lost at once. */
export const backupFiles = (): Files | undefined => (process.env.BACKUP_DIR ? diskFiles(resolve(/* turbopackIgnore: true */ process.env.BACKUP_DIR)) : undefined);

/** Letters, digits, dash and underscore, folders between. Nothing that can climb out of the folder. */
export const safePath = (path: string) => /^[a-z0-9_-]+(\/[a-z0-9_-]+)*\.[a-z0-9]+$/i.test(path);

export function diskFiles(root: string): Files {
  const at = (path: string) => {
    if (!safePath(path)) throw new Error(`Not a file name: ${path}`);
    return join(/* turbopackIgnore: true */ root, path);
  };
  return {
    async list() {
      const all = await readdir(/* turbopackIgnore: true */ root, { recursive: true, withFileTypes: true }).catch((e: NodeJS.ErrnoException) => { if (e.code === "ENOENT") return []; throw e; });
      // Half a file from a stopped run has two dots in its name, and is not one of ours.
      return all.filter((f) => f.isFile()).map((f) => relative(root, join(f.parentPath, f.name)).replaceAll("\\", "/")).filter(safePath);
    },
    has: (path) => stat(at(path)).then((s) => s.isFile(), () => false),
    read: (path) => readFile(at(path)).catch((e: NodeJS.ErrnoException) => { if (e.code === "ENOENT") return undefined; throw e; }),
    async open(path) {
      const file = at(path);
      const about = await stat(file).catch(() => undefined);
      if (!about?.isFile()) return undefined;
      return { size: about.size, part: (from, to) => Readable.toWeb(createReadStream(file, { start: from, end: to })) as ReadableStream<Uint8Array> };
    },
    async write(path, bytes) {
      const file = at(path);
      // An original is written once. Whatever else goes wrong, there is always something to go back to.
      if (path.startsWith("originals/") && (await stat(file).then(() => true, () => false))) throw new Error(`The original is already kept: ${path}`);
      const part = `${file}.${randomUUID()}.part`;
      await mkdir(dirname(file), { recursive: true });
      // Moved into place when it is whole, so a stopped run never leaves half a file.
      await writeFile(part, bytes);
      await rename(part, file);
    },
    remove: (path) => rm(at(path), { force: true }),
  };
}
