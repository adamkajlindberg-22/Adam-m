import { Directory, File, Paths } from "expo-file-system";

/** What the app remembers, as files that only the app can read. The phone keeps them sealed until it has been unlocked. */
const folder = new Directory(Paths.document, "kept");
const file = (name: string) => new File(folder, `${name}.json`);

export async function read<T>(name: string): Promise<T | undefined> {
  try {
    const f = file(name);
    return f.exists ? (JSON.parse(await f.text()) as T) : undefined;
  } catch {
    // Half a file is no file.
    return undefined;
  }
}
/** Written beside the old one and then put in its place, so that a phone that dies in the middle still has the old. */
export async function write(name: string, value: unknown): Promise<void> {
  folder.create({ intermediates: true, idempotent: true });
  const next = new File(folder, `${name}.next`);
  await next.write(JSON.stringify(value));
  await next.move(file(name), { overwrite: true });
}
export async function drop(name: string): Promise<void> {
  const f = file(name);
  if (f.exists) f.delete();
}
