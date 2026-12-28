/** The app in a browser is only for trying it out. Pictures live as long as the page does. */
const blobs = new Map<string, Blob>();
const urls = new Map<string, string>();
export const at = (name: string) => urls.get(name) ?? "";

export async function keepPhoto(uri: string, name: string): Promise<{ uri: string; type: string; width: number; height: number }> {
  const blob = await (await fetch(uri)).blob();
  const { width, height } = await createImageBitmap(blob);
  blobs.set(name, blob);
  urls.set(name, URL.createObjectURL(blob));
  return { uri: name, type: blob.type || "image/jpeg", width, height };
}
export async function keepFile(uri: string, name: string): Promise<{ uri: string; type: string }> {
  const blob = await (await fetch(uri)).blob();
  blobs.set(name, blob);
  urls.set(name, URL.createObjectURL(blob));
  return { uri: name, type: "application/pdf" };
}
export function dropMine(name: string) {
  blobs.delete(name);
}
export function dropEverything() {
  blobs.clear();
}
export async function upload(url: string, name: string, type: string, headers: Record<string, string>): Promise<{ status: number; body: string }> {
  const res = await fetch(url, { method: "POST", headers: { ...headers, "content-type": type }, body: blobs.get(name) });
  return { status: res.status, body: await res.text() };
}
export async function handOver(name: string, text: string, type: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
}
export async function openFile(url: string, _name: string, headers: Record<string, string>): Promise<void> {
  const blob = await (await fetch(url, { headers })).blob();
  window.open(URL.createObjectURL(blob));
}
export const openMine = async (name: string) => void window.open(at(name));
export const keptPicture = (_key: string): string | undefined => undefined;
export const keepHomes = async (_wanted: { key: string; url: string }[], _stop: () => boolean): Promise<void> => {};
