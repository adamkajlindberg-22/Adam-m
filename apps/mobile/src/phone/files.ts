import { Directory, File, Paths, UploadType } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Sharing from "expo-sharing";

/**
 * The client's own pictures and receipts, and copies of the homes they may want to look at without signal. An iPhone
 * moves the app's folder when the app is updated, so only the end of each address is ever remembered.
 */
const mine = new Directory(Paths.document, "mine");
const homes = new Directory(Paths.document, "homes");
const EDGE = 2000;

export const at = (name: string) => new File(mine, name).uri;

/** Smaller, upright and without the place it was taken. Everything the camera wrote about it stays behind. */
export async function keepPhoto(uri: string, name: string): Promise<{ uri: string; type: string; width: number; height: number }> {
  mine.create({ intermediates: true, idempotent: true });
  const whole = await ImageManipulator.manipulate(uri).renderAsync();
  const small = Math.max(whole.width, whole.height) > EDGE ? await ImageManipulator.manipulate(whole).resize(whole.width >= whole.height ? { width: EDGE } : { height: EDGE }).renderAsync() : whole;
  const saved = await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
  const to = new File(mine, `${name}.jpg`);
  await new File(saved.uri).move(to, { overwrite: true });
  return { uri: to.name, type: "image/jpeg", width: saved.width, height: saved.height };
}
export async function keepFile(uri: string, name: string): Promise<{ uri: string; type: string }> {
  mine.create({ intermediates: true, idempotent: true });
  const to = new File(mine, `${name}.pdf`);
  await new File(uri).copy(to, { overwrite: true });
  return { uri: to.name, type: "application/pdf" };
}
export function dropMine(name: string) {
  const f = new File(mine, name);
  if (f.exists) f.delete();
}
export function dropEverything() {
  for (const folder of [mine, homes]) if (folder.exists) folder.delete();
}

export async function upload(url: string, name: string, type: string, headers: Record<string, string>): Promise<{ status: number; body: string }> {
  return new File(mine, name).upload(url, { httpMethod: "POST", uploadType: UploadType.BINARY_CONTENT, mimeType: type, headers: { ...headers, "content-type": type } });
}

/** Hands the client a file, through the phone's own sheet. */
export async function handOver(name: string, text: string, type: string): Promise<void> {
  const f = new File(Paths.cache, name);
  await f.write(text);
  await Sharing.shareAsync(f.uri, { mimeType: type });
}
/** Opens something only the client may read, such as a receipt, in the phone's own viewer. */
export async function openFile(url: string, name: string, headers: Record<string, string>): Promise<void> {
  const f = await File.downloadFileAsync(url, new File(Paths.cache, name), { headers, idempotent: true });
  await f.preview();
}
export const openMine = (name: string) => new File(mine, name).preview();

/* ---- Homes to look at without signal ---- */

let here: Set<string> | undefined;
const known = () => (here ??= new Set(homes.exists ? homes.list().map((f) => f.name) : []));
export const keptPicture = (key: string) => (known().has(key) ? new File(homes, key).uri : undefined);

/** Fetches what is missing, a few at a time, and throws away what nobody asks for any more. */
export async function keepHomes(wanted: { key: string; url: string }[], stop: () => boolean): Promise<void> {
  const names = new Set(wanted.map((w) => w.key));
  for (const key of [...known()]) {
    if (names.has(key)) continue;
    known().delete(key);
    const f = new File(homes, key);
    if (f.exists) f.delete();
  }
  const missing = wanted.filter((w) => !known().has(w.key));
  if (!missing.length) return;
  homes.create({ intermediates: true, idempotent: true });
  const next = async (): Promise<void> => {
    const one = missing.shift();
    if (!one || stop()) return;
    const half = new File(homes, `${one.key}.half`);
    try {
      await File.downloadFileAsync(one.url, half, { idempotent: true });
      await half.move(new File(homes, one.key), { overwrite: true });
      known().add(one.key);
    } catch {
      // It is asked for again the next time the app has signal.
      if (half.exists) half.delete();
    }
    return next();
  };
  await Promise.all([next(), next(), next()]);
}
